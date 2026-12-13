/**
 * The picture at `path` decoded to RGBA bytes, `{ width, height, data }`; null when it will not
 * load, or on a page that cannot load pictures.
 */
export function decodePixels(path) {
    return new Promise((resolve) => {
        if (typeof Image === 'undefined' || typeof document === 'undefined') { resolve(null); return; }
        const img = new Image();
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(img, 0, 0);
                const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
                resolve({ width: canvas.width, height: canvas.height, data });
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = path;
    });
}
