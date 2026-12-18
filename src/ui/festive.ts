import { seasonOf, today } from '../store/season'
import { getData, useAppData } from '../store/store'

/** True while it is Christmas and the owner has not turned the Christmas look off. */
export const isFestive = () => seasonOf(today()) === 'christmas' && getData().settings.festive
export const useFestive = (): boolean => seasonOf(today()) === 'christmas' && useAppData().settings.festive
/** True while it is Christmas, whatever the setting: decides whether the setting is offered at all. */
export const inSeason = () => seasonOf(today()) === 'christmas'
