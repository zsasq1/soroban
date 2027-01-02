/* Скачать все файлы одной сборки в хранилище. Общее для сервис-воркера и страницы */
export interface Version { v: string; files: string[] }

/** пометка «мимо хранилища»: такие запросы сервис-воркер не трогает, а у сервера под новым адресом нет старой копии */
export const FRESH = 'fresh';

/** имя с отпечатком содержимого не меняется вместе с версией: такой файл берём из прошлой сборки, а не качаем снова */
const kept = async (f: string): Promise<Response | undefined> => /-[0-9a-f]{8}\.\w+$/.test(f) ? caches.match(f) : undefined;

/** либо вся сборка целиком, либо ничего: старые файлы вперемешку с новыми хуже, чем старая версия */
export const fill = async (name: string, { v, files }: Version): Promise<void> => {
  const got = await Promise.all(files.map(async (f) => { const r = await kept(f) ?? await fetch(`${f}?${FRESH}=${v}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return [f, r] as const; }));
  const page = await got.find(([f]) => f === './')![1].clone().text(); if (!page.includes(v)) throw new Error('страница от другой сборки');
  const c = await caches.open(name); await Promise.all(got.map(([f, r]) => c.put(f, r)));
};
