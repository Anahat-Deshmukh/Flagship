import { useEffect, useRef } from 'react'

// A static, sampled fabric surface. Repaint only if its rendered size changes.
function draw(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const scale = Math.min(2, window.devicePixelRatio)
  canvas.width = canvas.clientWidth * scale
  canvas.height = canvas.clientHeight * scale
  context.scale(canvas.width / 720, canvas.height / 460)

  for (let row = 0; row <= 94; row++) {
    const v = row / 94
    for (let col = 0; col <= 178; col++) {
      const u = col / 178
      const wave = u * 7.6 - 0.78 + v * 0.93
      const crest = Math.sin(wave)
      const twist = Math.cos(wave)
      const edge = Math.sin(u * Math.PI)
      const x = 70 + u * 505 + v * 56 + 23 * twist + 11 * Math.sin(v * 4 + u * 4)
      const y = 140 + v * 233 - 45 * crest - 57 * u + 20 * Math.sin(u * 11 + v * 3) * edge
      const light = (1 + Math.cos(wave - 0.25 + 0.5 * Math.sin(u * 10 + v * 2))) / 2
      const rim = row === 0 || row === 94 || col === 0 || col === 178
      const intensity = Math.pow(light, 1.8)
      const brightness = Math.round(36 + 34 * intensity + (rim ? 12 : 0) + crest * 5)
      context.fillStyle = `hsl(${226 - intensity * 11} 100% ${brightness}%)`
      context.beginPath()
      context.arc(x, y, rim ? 1.33 : 0.66 + 0.55 * light, 0, Math.PI * 2)
      context.fill()
    }
  }
}

export function FlagArt() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const observer = new ResizeObserver(() => draw(element))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="flag-art" aria-hidden="true">
      <div className="guides">
        <span />
        <span />
        <span />
        <span />
      </div>
      <canvas ref={canvas} />
    </div>
  )
}
