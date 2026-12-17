import './speech.css'
import {Face} from './CharacterArt'

interface Props {
  className: string
  player?: boolean
  role?:number
  label: string
  onClick?: () => void
}

export default function PortraitSlot({className, player, role, label, onClick}: Props) {
  const classes = 'portrait-slot ' + className + (player ? ' is-player' : '')
  const picture = <Face role={player?0:role}/>
  return onClick ? (
    <button type="button" className={classes + ' is-clickable'} aria-label={label} title={label} onClick={onClick}>
      {picture}
    </button>
  ) : (
    <span className={classes} role="img" aria-label={label}>{picture}</span>
  )
}
