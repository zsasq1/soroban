/* Картинки и данные, которые сборщик вкладывает прямо в файл */
declare module '*.bin' { const base64: string; export default base64; }
declare module '*.webp' { const url: string; export default url; }
