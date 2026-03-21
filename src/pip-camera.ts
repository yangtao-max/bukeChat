let pipStream: MediaStream | null = null

export function initPipCamera(): void {
  const video = document.querySelector<HTMLVideoElement>('#local-pip')
  const placeholder = document.querySelector<HTMLParagraphElement>('#pip-placeholder')
  const btnOn = document.querySelector<HTMLButtonElement>('#btn-pip-on')
  const btnOff = document.querySelector<HTMLButtonElement>('#btn-pip-off')
  if (!video || !placeholder || !btnOn || !btnOff) return

  const v = video
  const ph = placeholder
  const on = btnOn
  const off = btnOff

  function stopPip() {
    pipStream?.getTracks().forEach((t) => t.stop())
    pipStream = null
    v.srcObject = null
    ph.hidden = false
    v.classList.remove('local-pip-active')
    on.hidden = false
    off.hidden = true
  }

  on.addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      pipStream?.getTracks().forEach((t) => t.stop())
      pipStream = stream
      v.srcObject = stream
      await v.play().catch(() => {})
      ph.hidden = true
      v.classList.add('local-pip-active')
      on.hidden = true
      off.hidden = false
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      ph.textContent = `无法开启摄像头：${msg}`
      ph.hidden = false
    }
  })

  off.addEventListener('click', () => {
    stopPip()
    ph.textContent = '摄像头未开启'
  })
}
