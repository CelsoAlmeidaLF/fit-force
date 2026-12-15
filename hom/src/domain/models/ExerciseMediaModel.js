// @ts-nocheck
/**
 * Domínio: Regras de validação e classificação de mídia customizada por exercício
 * (Imagem estática, GIF animado ou Vídeo curto).
 * Bloqueia explicitamente SVG (image/svg+xml) para prevenir XSS embutido.
 */
export class ExerciseMediaModel {
    static ALLOWED_MIME = Object.freeze({
        'image/jpeg': 'image',
        'image/png': 'image',
        'image/webp': 'image',
        'image/gif': 'gif',
        'video/mp4': 'video',
        'video/webm': 'video',
        'video/quicktime': 'video'
    });
    static ACCEPT_ATTR = Object.keys(this.ALLOWED_MIME).join(',');
    static MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
    static MAX_MOTION_BYTES = 15 * 1024 * 1024; // 15 MB (GIF ou vídeo curto)
    /** Classifica o MIME em 'image' | 'gif' | 'video', ou null se não permitido. */
    static classifyKind(mimeType) {
        const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
        return this.ALLOWED_MIME[clean] || null;
    }
    static kindLabel(kind) {
        if (kind === 'video')
            return 'Vídeo curto';
        if (kind === 'gif')
            return 'GIF animado';
        if (kind === 'image')
            return 'Imagem';
        return 'Mídia';
    }
    static formatSize(bytes) {
        const n = Number(bytes) || 0;
        if (n >= 1024 * 1024)
            return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
        return `${Math.max(1, Math.round(n / 1024))} KB`;
    }
    /**
     * Valida um arquivo (File/Blob-like) antes de gravar no IndexedDB.
     * @param {{type?:string, size?:number, name?:string}} file
     */
    static validateFile(file) {
        if (!file)
            return { ok: false, error: 'Nenhum arquivo selecionado.' };
        const cleanMime = String(file.type || '').split(';')[0].trim().toLowerCase();
        const kind = this.classifyKind(cleanMime);
        if (!kind) {
            return {
                ok: false,
                error: 'Formato não suportado. Use JPG, PNG, WebP, GIF ou vídeo curto (MP4/WebM).'
            };
        }
        const size = Number(file.size) || 0;
        if (size <= 0) {
            return { ok: false, error: 'O arquivo selecionado está vazio.' };
        }
        const limit = kind === 'image' ? this.MAX_IMAGE_BYTES : this.MAX_MOTION_BYTES;
        if (size > limit) {
            const limitMb = Math.round(limit / (1024 * 1024));
            return {
                ok: false,
                error: `Arquivo muito grande (${this.formatSize(size)}). Limite máximo: ${limitMb} MB.`
            };
        }
        return { ok: true, kind, mimeType: cleanMime, size };
    }
}
