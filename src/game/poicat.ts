export interface Cat {
  id: string
  label: string
  icon: string
  color: string
}

export const CATS: Cat[] = [
  { id: 'edu', label: 'Okul', icon: 'school', color: '#ffb84d' },
  { id: 'health', label: 'Sağlık', icon: 'health', color: '#ff5d6c' },
  { id: 'pharmacy', label: 'Eczane', icon: 'pill', color: '#4fd18b' },
  { id: 'sport', label: 'Spor', icon: 'sport', color: '#7bdc5a' },
  { id: 'shop', label: 'Market', icon: 'cart', color: '#4da3ff' },
  { id: 'food', label: 'Yeme-İçme', icon: 'food', color: '#ff8a4d' },
  { id: 'fuel', label: 'Akaryakıt', icon: 'fuel', color: '#ffd23f' },
  { id: 'worship', label: 'Cami', icon: 'mosque', color: '#37c9a8' },
  { id: 'gov', label: 'Kamu', icon: 'gov', color: '#b38bff' },
  { id: 'hotel', label: 'Konaklama', icon: 'hotel', color: '#ff7ac8' },
  { id: 'culture', label: 'Tarih/Kültür', icon: 'castle', color: '#e0b46a' },
  { id: 'park', label: 'Park', icon: 'tree', color: '#59b35a' },
  { id: 'bank', label: 'Banka', icon: 'bank', color: '#8aa4c8' },
  { id: 'home', label: 'Apartman', icon: 'home', color: '#9aa7b5' },
  { id: 'transit', label: 'Ulaşım', icon: 'bus', color: '#6fd3ff' },
  { id: 'other', label: 'Diğer', icon: 'pin', color: '#c9d3dd' },
]
export const CAT_BY_ID: Record<string, Cat> = Object.fromEntries(CATS.map((c) => [c.id, c]))

const MAP: Record<string, string> = {
  school: 'edu', college: 'edu', university: 'edu', kindergarten: 'edu', library: 'edu', language_school: 'edu', driving_school: 'edu', music_school: 'edu', research_institute: 'edu',
  hospital: 'health', clinic: 'health', doctors: 'health', dentist: 'health', veterinary: 'health', healthcare: 'health', ambulance_station: 'health', optician: 'health',
  pharmacy: 'pharmacy', chemist: 'pharmacy',
  stadium: 'sport', pitch: 'sport', sports_centre: 'sport', fitness_centre: 'sport', swimming_pool: 'sport', sports_hall: 'sport', gym: 'sport', track: 'sport', stadium_building: 'sport',
  supermarket: 'shop', convenience: 'shop', mall: 'shop', clothes: 'shop', shoes: 'shop', bakery: 'shop', butcher: 'shop', greengrocer: 'shop', furniture: 'shop', hardware: 'shop', doityourself: 'shop', electronics: 'shop', computer: 'shop', mobile_phone: 'shop', florist: 'shop', jewelry: 'shop', kiosk: 'shop', department_store: 'shop', car: 'shop', car_repair: 'shop', tyres: 'shop', hairdresser: 'shop', beauty: 'shop', curtain: 'shop', books: 'shop', stationery: 'shop', variety_store: 'shop', retail: 'shop', commercial: 'shop', marketplace: 'shop', optician_shop: 'shop', copyshop: 'shop', laundry: 'shop', car_wash: 'shop', car_rental: 'shop',
  restaurant: 'food', cafe: 'food', fast_food: 'food', bar: 'food', pub: 'food', ice_cream: 'food', food_court: 'food', confectionery: 'food', pastry: 'food', tea: 'food',
  fuel: 'fuel', charging_station: 'fuel',
  place_of_worship: 'worship', mosque: 'worship', church: 'worship', chapel: 'worship', religious: 'worship', cathedral: 'worship',
  townhall: 'gov', government: 'gov', police: 'gov', fire_station: 'gov', courthouse: 'gov', prison: 'gov', post_office: 'gov', public: 'gov', embassy: 'gov', community_centre: 'gov', military: 'gov', office: 'gov', political_party: 'gov', union: 'gov', civic: 'gov', barracks: 'gov',
  hotel: 'hotel', motel: 'hotel', guest_house: 'hotel', hostel: 'hotel', dormitory: 'hotel',
  square: 'culture', museum: 'culture', attraction: 'culture', castle: 'culture', ruins: 'culture', monument: 'culture', memorial: 'culture', tomb: 'culture', theatre: 'culture', cinema: 'culture', arts_centre: 'culture', archaeological_site: 'culture', artwork: 'culture', viewpoint: 'culture', theme_park: 'culture', fort: 'culture', tower: 'culture', fountain: 'culture', clock: 'culture',
  park: 'park', garden: 'park', playground: 'park', picnic_site: 'park', recreation_ground: 'park', nature_reserve: 'park',
  bank: 'bank', atm: 'bank', insurance: 'bank', bureau_de_change: 'bank', money_transfer: 'bank', lawyer: 'bank', accountant: 'bank',
  platform: 'transit', rail: 'transit', station: 'transit', bus_station: 'transit', halt: 'transit', stop_position: 'transit', aerodrome: 'transit', terminal: 'transit', bus_stop: 'transit',
  cemetery: 'culture', industrial_zone: 'other', town: 'other',
  apartments: 'home', residential: 'home', house: 'home', detached: 'home', terrace: 'home', yes: 'home', building: 'home',
}

export function catOf(kind: string): Cat {
  return CAT_BY_ID[MAP[kind] ?? 'other']
}

/** Display label for the OSM kind in Turkish. */
export const KIND_TR: Record<string, string> = {
  town: 'İlçe', place: 'Yer', 
  school: 'Okul', college: 'Kolej', university: 'Üniversite', kindergarten: 'Anaokulu', hospital: 'Hastane', clinic: 'Klinik', doctors: 'Doktor', dentist: 'Diş hekimi', pharmacy: 'Eczane',
  stadium: 'Stadyum', pitch: 'Saha', sports_centre: 'Spor merkezi', fitness_centre: 'Spor salonu', supermarket: 'Süpermarket', convenience: 'Bakkal', mall: 'AVM', bakery: 'Fırın', restaurant: 'Restoran',
  cafe: 'Kafe', fast_food: 'Fast food', fuel: 'Akaryakıt', place_of_worship: 'İbadethane', townhall: 'Belediye', government: 'Kamu binası', police: 'Polis', fire_station: 'İtfaiye', hotel: 'Otel',
  square: 'Meydan', museum: 'Müze', attraction: 'Gezilecek yer', castle: 'Kale', ruins: 'Kalıntı', tomb: 'Türbe', theatre: 'Tiyatro', cinema: 'Sinema', park: 'Park', bank: 'Banka', atm: 'ATM', apartments: 'Apartman',
  platform: 'Durak', rail: 'Tren', cemetery: 'Mezarlık', residential: 'Konut', dormitory: 'Yurt', office: 'Ofis', commercial: 'Ticari', retail: 'Mağaza', clothes: 'Giyim', prison: 'Cezaevi', theme_park: 'Tema park', community_centre: 'Toplum merkezi',
}
export const kindTr = (k: string) => KIND_TR[k] ?? k.replace(/_/g, ' ')
