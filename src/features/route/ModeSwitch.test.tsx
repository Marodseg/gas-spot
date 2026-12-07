import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { usePreferences } from '../../stores/preferences'
import { useSession } from '../../stores/session'
import { ModeSwitch } from './ModeSwitch'

afterEach(() => {
  useSession.setState(useSession.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
})

describe('ModeSwitch', () => {
  it('permite cambiar con flechas y descubre el buscador aunque el panel estuviera a pantalla completa', async () => {
    useSession.getState().setSheet('full')
    render(<ModeSwitch />)
    const user = userEvent.setup()
    await user.tab()
    expect(screen.getByRole('radio', { name: 'Cerca' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'En ruta' })).toBeChecked()
    expect(useSession.getState().sheet).toBe('half')
  })
})
