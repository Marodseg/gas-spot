import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { searchPlaces } from '../../api/geocode'
import { PlaceSearch } from './PlaceSearch'
import type { PlaceSuggestion } from '../../api/place-suggestions'

vi.mock('../../api/geocode', () => ({ searchPlaces: vi.fn() }))

const motril: PlaceSuggestion = { id: 'm', title: 'Motril', description: 'Municipio en Granada', label: 'Motril', latitude: 36.75, longitude: -3.52, source: 'search' }
const sevilla: PlaceSuggestion = { id: 's', title: 'Sevilla', description: 'Ciudad en Andalucía', label: 'Sevilla', latitude: 37.39, longitude: -5.99, source: 'search' }

describe('PlaceSearch', () => {
  it('no permite seleccionar una coincidencia antigua mientras escribe otra ciudad', async () => {
    let finish: ((places: PlaceSuggestion[]) => void) | undefined
    vi.mocked(searchPlaces).mockImplementation((q) =>
      q === 'Mot' ? Promise.resolve([motril]) : new Promise((resolve) => { finish = resolve }),
    )
    const choose = vi.fn()
    const user = userEvent.setup()
    render(<PlaceSearch onChoose={choose} />)
    const input = screen.getByRole('combobox')
    await user.type(input, 'Mot')
    expect(await screen.findByRole('option', { name: /^Motril/ })).toBeVisible()
    await user.clear(input)
    await user.type(input, 'Sev')
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('option', { name: /^Motril/ })).not.toBeInTheDocument()
    expect(choose).not.toHaveBeenCalled()
    await waitFor(() => expect(finish).toBeDefined())
    finish?.([sevilla])
    await user.click(await screen.findByRole('option', { name: /^Sevilla/ }))
    expect(choose).toHaveBeenCalledOnce()
    expect(choose).toHaveBeenCalledWith({ label: 'Sevilla', latitude: 37.39, longitude: -5.99, source: 'search' })
  })
})
