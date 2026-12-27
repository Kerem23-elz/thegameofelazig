/** the project's WhatsApp channel and its QR code: one hexadecimal number per row, most significant bit on the left */
export const WHATSAPP_URL = 'https://whatsapp.com/channel/0029Vb9umarIt5s1RhYKnD2g'
export const QR_SIZE = 33
export const QR_ROWS = '1fca47a7f 104239841 175353f5d 175206c5d 175077f5d 10550c841 1fd55557f 1112f00 17c58847c 1d0acee6e 1654e9116 424bd89e 1bfa534b9 304aeacf 1ac5f48c2 339258dc 10ca684b1 1980576ef bf6b5834 1ea13397d 2cd66cb8 1b14b1f05 11ea04982 132ad38c6 1e6c4a1fa 13df117 1fc5a9b54 10541ef1c 175e90df8 17582f193 1759b946c 1049a6a5c 1fd62a7aa'.split(' ').map((r) => parseInt(r.slice(0, -4) || '0', 16) * 65536 + parseInt(r.slice(-4), 16))

/** draws the code with its white margin of four modules into a square of `s` pixels */
export function drawQR(x: CanvasRenderingContext2D, px: number, py: number, s: number) {
  const m = s / (QR_SIZE + 8)
  x.fillStyle = '#ffffff'
  x.fillRect(px, py, s, s)
  x.fillStyle = '#0b141a'
  for (let r = 0; r < QR_SIZE; r++)
    for (let c = 0; c < QR_SIZE; c++) if (Math.floor(QR_ROWS[r] / 2 ** (QR_SIZE - 1 - c)) % 2) x.fillRect(px + Math.round((c + 4) * m), py + Math.round((r + 4) * m), Math.ceil(m), Math.ceil(m))
}
