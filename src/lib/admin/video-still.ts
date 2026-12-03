/*
 * A video's address with a place in it (a tenth of a second in), so the browser shows that frame
 * as the tile's picture. Without it Safari, the iPad's included, draws an empty box until the
 * video is played; the video itself still plays from the start of what is asked for.
 */
export const videoStill = (url: string) => (url.includes("#") ? url : `${url}#t=0.1`);
