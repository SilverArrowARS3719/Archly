// Meet Archie: the mascot's own page, linked from the planner's Help menu and the home page.
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Archie } from './Archie'
import './fonts.css'
import './logo.css'
import './legal.css'
import './cookies'

const FACTS = [
  ['Who he is', 'A rolled-up blueprint who came to life the first time someone measured a room twice. He has a floor plan drawn on his tummy and a tape measure he is never without.'],
  ['What he loves', 'Exact sizes, tidy corners and a good hallway. His favourite unit is the centimetre, and his favourite number is 90: just wide enough for a door.'],
  ['What he can’t stand', 'Furniture that blocks a door, and passwords like “password”. When you show your password, he covers his eyes.'],
  ['His motto', '“Measure twice, move furniture once.”'],
]
const JOBS = [
  ['Shows you round', 'The tour lights up one part of the planner at a time while Archie explains it. Play it again from the ? button whenever you like.'],
  ['Gives tips', 'Every few minutes he pops up with a useful idea, like how much space to leave beside a bed. Switch tips off from the ? button.'],
  ['Keeps you on track', 'The “Your first plan” guide ticks off each step, from your first room to saving it.'],
  ['Asks how it’s going', 'Now and then he asks for a rating. Your answer helps make Archly better.'],
  ['Looks after your login', 'He peeks over the login card, and looks away while you check your password.'],
]
const SAYS = [
  'Type 420 and press Enter: that wall is exactly 420 cm.',
  'Leave about 90 cm in front of a wardrobe, so the doors open.',
  'Drag a piece into the next room: it moves in with you.',
  'Try Walk: your home at eye height, like you are standing in it.',
]

function Page() {
  const [away, setAway] = useState(false)
  return (
    <main className="legal archiepage">
      <div className="legal__top"><a href="./"><span className="logo-mark" aria-hidden="true"></span> Archly</a><nav><a href="app.html">Planner</a><a href="privacy.html">Privacy</a></nav></div>
      <section className="archiepage__hero">
        <button className="archiepage__figure" onClick={() => setAway(!away)} aria-label={away ? 'Let Archie look again' : 'Make Archie cover his eyes'} title="Click Archie">
          <Archie away={away} />
        </button>
        <div>
          <h1>Meet Archie</h1>
          <p className="legal__date">Archly’s mascot, guide and chief measurer</p>
          <p>Archie helps you plan your home: he shows you round the planner, pops up with tips, and cheers you on from your first room to your finished plan. Click him to see what he does when you show your password.</p>
        </div>
      </section>

      <h2>About Archie</h2>
      <dl className="archiepage__facts">{FACTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>

      <h2>What he does in Archly</h2>
      <ul className="archiepage__jobs">{JOBS.map(([k, v]) => <li key={k}><strong>{k}</strong> {v}</li>)}</ul>

      <h2>Things Archie says</h2>
      <ul className="archiepage__says">{SAYS.map((s) => <li key={s}>“{s}”</li>)}</ul>

      <p><a href="app.html">Open the planner</a> and say hello. Archie is waiting with a tape measure.</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Page /></StrictMode>)
