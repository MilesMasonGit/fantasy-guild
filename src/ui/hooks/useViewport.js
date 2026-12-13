import { useEffect, useState } from 'react';

/** The window's inner size, `{ width, height }`, kept current on resize. */
export function useViewport() {
    const read = () => ({ width: window.innerWidth || 0, height: window.innerHeight || 0 });
    const [size, setSize] = useState(read);
    useEffect(() => {
        const onResize = () => setSize(read());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return size;
}
