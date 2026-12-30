import type { Category, CategoryRule, TransactionType } from '../types'
import { newId } from './id'
import { matchCategory } from './rules'

type Def = Omit<Category, 'id'> & { re?: RegExp; bank?: RegExp }

/** Порядок важен: более точные правила стоят выше общих. */
const DEFS: Def[] = [
  {
    name: 'Подписки',
    kind: 'expense',
    color: '#8b7bc7',
    re: /подписк|yandex.?plus|яндекс.?плюс|plus\.yandex|кинопоиск|kinopoisk|okko|окко|ivi\b|иви\b|wink|premier|spotify|netflix|apple\.com|icloud|google.?(one|storage)|youtube|telegram|vk.?(музык|combo|комбо)|литрес|litres|openai|chatgpt|cursor|pro подписка|плата за оповещ|оповещения об операц|обслуживани/i,
    bank: /цифров|подписк|онлайн-кино|сервисы банка|услуги банка/i,
  },
  {
    name: 'Кафе и доставка',
    kind: 'expense',
    color: '#e0915a',
    re: /кафе|cafe|кофе|coffee|cofix|шоколадниц|shokoladnic|surf.?coffee|dodo|додо|пицц|pizz|суши|sushi|вкусно.{0,5}точка|vkusno.{0,5}tochka|kfc|rostic|ростикс|burger|бургер|теремок|teremok|ресторан|restoran|restaurant|столов|stolov|пекарн|булочн|шаурм|тандыр|яндекс.?(еда|eda)|yandex.?(eda|food)|delivery|деливери|delivery club/i,
    bank: /фастфуд|ресторан|кафе/i,
  },
  {
    name: 'Еда',
    kind: 'expense',
    color: '#5a9e7c',
    essential: true,
    re: /пят[её]рочк|pyateroch|pyatyoroch|magnit|магнит|перекр[её]ст|perekrest|лента|lenta\b|ашан|auchan|дикси|dixi|dixy|вкусвилл|vkusvill|светофор|svetofor|монетка|monetka|красное.{0,4}белое|krasnoe|бристоль|bristol|fix.?price|фикс.?прайс|самокат|samokat|лавка|lavka|о'кей|o'key|купер|kuper|metro c|гипер|продукт|produkt|супермаркет|supermarket|spar\b|верный|чижик|chizhik|мария.?ра|ярче/i,
    bank: /супермаркет|продукт/i,
  },
  {
    name: 'Транспорт',
    kind: 'expense',
    color: '#5b8fc9',
    essential: true,
    re: /такси|taxi|яндекс.?(го|go)|yandex.?(go|taxi)|yandex\*\d+\*go|ситимобил|citymobil|метрополитен|mosmetro|mos.?transport|мосгортранс|тройка|troika|транспорт|transport|автобус|ржд|rzd|аэрофлот|aeroflot|s7\b|победа|азс|azs|лукойл|lukoil|газпромнефт|gazprom.?neft|роснефть|rosneft|татнефть|tatneft|teboil|заправ|парковк|parking|делимобиль|delimobil|whoosh|вуш|каршеринг|автодор|avtodor/i,
    bank: /транспорт|такси|топлив|заправ|каршеринг|авиабилет|ж\/д|автоуслуг|платные дороги/i,
  },
  {
    name: 'Жильё',
    kind: 'expense',
    color: '#c9a24a',
    essential: true,
    re: /жкх|жку|zhkh|коммунал|квартплат|мосэнерго|mosenergo|энергосбыт|energosbyt|водоканал|vodokanal|газпром межрегион|епд|еирц|eirc|управляющ.{0,5}компан|тсж|капремонт|аренд|ипотек|леруа|leroy|лемана|lemana|оби\b|hoff|хофф/i,
    bank: /жкх|ремонт/i,
  },
  {
    name: 'Связь',
    kind: 'expense',
    color: '#6aa9b0',
    essential: true,
    re: /(^|[^a-zа-я])(мтс|mts|билайн|beeline|мегафон|megafon|tele2|теле2|t2\b|yota|йота|ростелеком|rostelecom|дом\.?ру|domru|т-мобайл|t-mobile|тинькофф мобайл)/i,
    bank: /связь|мобильн|интернет/i,
  },
  {
    name: 'Здоровье',
    kind: 'expense',
    color: '#d4788a',
    essential: true,
    re: /аптек|aptek|ригла|rigla|горздрав|gorzdrav|здрав|zdrav|столички|stolichki|еаптека|eapteka|клиник|klinik|clinic|стомат|stomat|инвитро|invitro|гемотест|gemotest|хеликс|helix|медси|medsi|медицин|medic|оптик|optik/i,
    bank: /аптек|медиц/i,
  },
  {
    name: 'Развлечения',
    kind: 'expense',
    color: '#b07cc6',
    re: /кино|kino|cinema|театр|teatr|музей|muze|афиша|afisha|kassir|кассир|ticketland|steam|playstation|фитнес|fitness|ddx|спорт|sport|бассейн|боулинг|(^|\s)(бар|паб|bar|pub)(\s|$)|отел|hotel|островок|ostrovok|суточно|sutochno|aviasales|авиасейлс/i,
    bank: /развлеч|кино|спорт|отел|турагент|искусств|фитнес/i,
  },
  {
    name: 'Покупки',
    kind: 'expense',
    color: '#7c8aa5',
    re: /ozon|озон|wildberries|вайлдберриз|\bwb\b|яндекс.?маркет|yandex.?market|market\.yandex|авито|avito|мегамаркет|megamarket|aliexpress|dns|днс|м\.?видео|mvideo|эльдорадо|eldorado|ситилинк|citilink|золотое яблоко|goldapple|летуаль|letu|lamoda|ламода|gloria|детский мир|detmir|читай.?город|chitai|барбер|barber|салон|salon|парикмахер/i,
    bank: /маркетплейс|одежд|обув|красот|разные товары|техник|книг|цветы|животн|космет/i,
  },
  {
    name: 'Переводы людям',
    kind: 'expense',
    color: '#a39a8c',
    re: /перевод|perevod|клиенту т|по номеру телефона|сбп|sbp|снятие наличн|банкомат/i,
    bank: /перевод|наличн/i,
  },
  { name: 'Прочее', kind: 'expense', color: '#b5b0a8' },
  {
    name: 'Зарплата',
    kind: 'income',
    color: '#3f8f68',
    re: /зарплат|заработн|аванс|премия|отпускн|salary|zarplat/i,
    bank: /зарплат/i,
  },
  {
    name: 'Кэшбэк и проценты',
    kind: 'income',
    color: '#6aa58a',
    re: /к[эе]шб[эе]к|cashback|процент|капитализац|вознагражден|бонус/i,
    bank: /бонус|процент|кэшбэк/i,
  },
  { name: 'Другой доход', kind: 'income', color: '#4f7f6a' },
]

export const UNCATEGORIZED = 'Без статьи'
export const UNCATEGORIZED_COLOR = '#cfcac2'

/** Добавляет недостающие статьи и обновляет цвета стандартных. */
export function ensureCategories(existing: Category[]): Category[] {
  const byName = new Map(DEFS.map((d) => [d.name, d]))
  const out = existing.map((c) => {
    const d = byName.get(c.name)
    return d ? { ...c, color: d.color, essential: c.essential ?? d.essential } : c
  })
  for (const d of DEFS) {
    if (!out.some((c) => c.name === d.name)) {
      out.push({ id: newId(), name: d.name, kind: d.kind, color: d.color, essential: d.essential })
    }
  }
  const rank = (c: Category) => {
    const i = ORDER.indexOf(c.name)
    return i < 0 ? ORDER.indexOf('Прочее') - 0.5 : i
  }
  return out.sort((a, b) => rank(a) - rank(b))
}

const ORDER = ['Еда', 'Кафе и доставка', 'Жильё', 'Транспорт', 'Покупки', 'Здоровье', 'Развлечения', 'Подписки', 'Связь', 'Переводы людям', 'Прочее', 'Зарплата', 'Кэшбэк и проценты', 'Другой доход']

/** Статья для операции: сначала правила пользователя, потом категория банка и словарь. */
export function guessCategory(
  payee: string,
  type: TransactionType,
  categories: Category[],
  rules: CategoryRule[],
  bankCategory?: string,
): string | undefined {
  if (type === 'transfer') return undefined
  const own = categories.filter((c) => c.kind === type)
  const ids = new Set(own.map((c) => c.id))
  const learned = matchCategory(
    payee,
    rules.filter((r) => ids.has(r.categoryId)),
  )
  if (learned) return learned

  const defs = DEFS.filter((d) => d.kind === type)
  const idOf = (d?: Def) => (d ? own.find((c) => c.name === d.name)?.id : undefined)

  // Подписки и доставку словарь различает точнее, чем общие категории банка.
  const byText = defs.find((d) => d.re?.test(payee))
  const byBank = bankCategory ? defs.find((d) => d.bank?.test(bankCategory)) : undefined
  if (byText?.name === 'Подписки' || byText?.name === 'Кафе и доставка') return idOf(byText)
  return idOf(byBank) ?? idOf(byText)
}

export function isEssential(c?: Category): boolean {
  return Boolean(c?.essential)
}
