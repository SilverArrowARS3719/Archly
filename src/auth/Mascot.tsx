import { Archie } from '../Archie'

/** Archie peeking over the login card. He blinks and waves now and then; while your password shows he
 *  turns away and covers his eyes with both mitts. The motion lives in auth.css. */
export function Mascot({ away }: { away: boolean }) {
  return (
    <div className={'mascot' + (away ? ' is-away' : '')} aria-hidden="true">
      <Archie away={away} />
    </div>
  )
}
