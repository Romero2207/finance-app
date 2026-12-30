import { useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { formatPhone } from '../lib/profile'

export function ProfileCard() {
  const { data, saveProfile, demo } = useApp()
  const profile = data.profile
  const filled = Boolean(profile?.name || profile?.phone)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  function edit() {
    setName(profile?.name || '')
    setPhone(profile?.phone || '')
    setEditing(true)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    saveProfile({ name: name.trim(), phone: formatPhone(phone) })
    setEditing(false)
  }

  if (demo) return <div className="sheet muted">Профиль можно заполнить после выхода из примера.</div>

  if (editing) {
    return (
      <form className="sheet" onSubmit={submit}>
        <label className="field">
          <span>Имя</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={40} autoFocus />
        </label>
        <label className="field">
          <span>Телефон, если нужно</span>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+7 900 000-00-00" maxLength={20} />
        </label>
        <div className="btn-row">
          <button className="btn" type="submit">Сохранить</button>
          <button className="btn secondary" type="button" onClick={() => setEditing(false)}>Отмена</button>
        </div>
      </form>
    )
  }

  return (
    <div className="sheet">
      {filled ? (
        <div className="profile-row">
          <span className="avatar">{(profile?.name || 'Я').slice(0, 1).toUpperCase()}</span>
          <div className="grow">
            <div className="row-title">{profile?.name || 'Без имени'}</div>
            {profile?.phone && <div className="row-sub">{profile.phone}</div>}
          </div>
          <button type="button" className="link-quiet" onClick={edit}>Изменить</button>
        </div>
      ) : (
        <button type="button" className="btn secondary" onClick={edit}>Заполнить профиль</button>
      )}
      <p className="hint">
        Входить не нужно. Профиль хранится на этом устройстве вместе с операциями и попадает в
        резервную копию.
      </p>
    </div>
  )
}
