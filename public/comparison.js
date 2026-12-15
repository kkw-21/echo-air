// Keep the perspective in the page link, including for offline replays.
// Source identities, frame indices and exports never change.
const match = (() => {
  let flipped = new URLSearchParams(location.hash.slice(1)).get('you') === 'momo'
  const style = getComputedStyle(document.documentElement)
  const palette = ['--team','--rival'].map(name=>style.getPropertyValue(name).trim())
  const text = ['--team-text','--rival-text'].map(name=>style.getPropertyValue(name).trim())
  function linkViews() {
    for(const link of document.querySelectorAll('a[data-review]')){
      link.hash = flipped ? 'you=momo' : ''
    }
  }
  linkViews()
  return {
    get flipped(){return flipped},
    get order(){return flipped ? ['M','T'] : ['T','M']},
    name:k=>k==='T'?'Tess':'Momo',
    role:i=>i?'opponent':'you',
    palette, text,
    swap(){
      flipped=!flipped
      history.replaceState(null,'',flipped?'#you=momo':'#you=tess')
      linkViews()
    }
  }
})()
