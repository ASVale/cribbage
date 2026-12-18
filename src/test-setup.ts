import { setClock } from './store/season'

// The unit tests run as if it were the middle of summer, so they give the same answers all year.
setClock(new Date(2026, 6, 1, 12))
