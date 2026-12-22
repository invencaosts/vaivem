/** A foto do produto voa até a sacola, e a sacola dá um pulo. */
export function flyToBag(source: Element | null | undefined) {
  const bag = document.querySelector('[data-sacola]')
  const image = source?.querySelector('img')
  if (!bag || !source || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const jump = () =>
    bag.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-3deg)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' })
  if (!image) return void jump()

  const from = image.getBoundingClientRect()
  const to = bag.getBoundingClientRect()
  const size = Math.min(from.width, from.height, 150)
  const dish = document.createElement('div')
  Object.assign(dish.style, {
    position: 'fixed', zIndex: '80', pointerEvents: 'none', borderRadius: '50%', width: `${size}px`, height: `${size}px`,
    left: `${from.left + (from.width - size) / 2}px`, top: `${from.top + (from.height - size) / 2}px`,
    background: `center / cover url("${image.currentSrc || image.src}")`, boxShadow: '0 18px 40px rgb(0 0 0 / .3)',
  })
  document.body.append(dish)
  const x = to.left + to.width / 2 - (from.left + from.width / 2)
  const y = to.top + to.height / 2 - (from.top + from.height / 2)
  dish.animate(
    [
      { transform: 'scale(.9)', easing: 'ease-out' },
      { transform: `translate(${x * 0.35}px, ${Math.min(y * 0.1, -30)}px) scale(1) rotate(60deg)`, offset: 0.35, easing: 'ease-in' },
      { transform: `translate(${x}px, ${y}px) scale(.18) rotate(220deg)`, opacity: 0.9 },
    ],
    { duration: 680 }
  ).finished.catch(() => undefined).then(() => {
    dish.remove()
    jump()
  })
}
