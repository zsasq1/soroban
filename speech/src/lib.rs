//! What the trainer needs from tinyasr: load the models, "is somebody speaking" for 32 ms, and one spoken number.
#![allow(unsafe_code)]
use tinyasr::{Files, Models, VadState};

static mut MODELS: Option<Models> = None;
static mut VAD: Option<VadState> = None;
static mut OUT: Vec<u8> = Vec::new();

fn layout(n: usize) -> core::alloc::Layout {
    core::alloc::Layout::from_size_align(n.max(1), 16).unwrap()
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    // SAFETY: the layout has a nonzero size.
    unsafe { std::alloc::alloc(layout(n)) }
}

/// # Safety: p came from alloc(n).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dealloc(p: *mut u8, n: usize) {
    unsafe { std::alloc::dealloc(p, layout(n)) }
}

/// 1: loaded. Both buffers may be freed afterwards.
/// # Safety: a and v point to an and vn bytes; one thread.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn load(a: *const u8, an: usize, v: *const u8, vn: usize) -> u32 {
    let f = unsafe { Files { asr: core::slice::from_raw_parts(a, an), vad: core::slice::from_raw_parts(v, vn) } };
    let m = Models::load(f).ok();
    let ok = m.is_some() as u32;
    unsafe { MODELS = m };
    ok
}

/// Forget what the voice detector has heard.
#[unsafe(no_mangle)]
pub extern "C" fn quiet() {
    unsafe { VAD = Some(VadState::new()) }
}

/// Speech probability of the next 512 samples (16 kHz).
/// # Safety: x points to 512 floats; one thread.
#[unsafe(no_mangle)]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn speech(x: *const f32) -> f32 {
    unsafe {
        let Some(m) = MODELS.as_ref() else { return 0.0 };
        m.speech(VAD.get_or_insert_with(VadState::new), core::slice::from_raw_parts(x, 512))
    }
}

/// The number said in `n` samples, as text: "value logp;value logp;...|logp of nothing|free text|its logp".
/// The result is `out_len()` bytes at the returned address, until the next call.
/// # Safety: x points to n floats; one thread.
#[unsafe(no_mangle)]
#[allow(static_mut_refs)]
pub unsafe extern "C" fn number(x: *const f32, n: usize, beam: usize) -> *const u8 {
    unsafe {
        let mut s = String::new();
        if let Some(h) = MODELS.as_ref().and_then(|m| m.number(core::slice::from_raw_parts(x, n), beam)) {
            for (v, p) in h.values.iter().take(5) {
                s += &format!("{v} {p:.2};");
            }
            s += &format!("|{:.2}|{}|{:.2}", h.nothing, h.free, h.free_logp);
        }
        OUT = s.into_bytes();
        OUT.as_ptr()
    }
}

#[unsafe(no_mangle)]
#[allow(static_mut_refs)]
pub extern "C" fn out_len() -> usize {
    unsafe { OUT.len() }
}
