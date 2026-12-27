// Elazığ districts: real centre coordinates + where each town sits on the compressed game map (metres, x east, z south, Merkez centre = 0,0)
export const DISTRICTS = [
  { id: 'baskil', name: 'Baskil', lat: 38.5678, lon: 38.8238, cx: -9800, cz: 2400 },
  { id: 'keban', name: 'Keban', lat: 38.7943, lon: 38.7444, cx: -9800, cz: -3000 },
  { id: 'agin', name: 'Ağın', lat: 38.9422, lon: 38.7186, cx: -9800, cz: -8400, from: 'keban' },
  { id: 'sivrice', name: 'Sivrice', lat: 38.4474, lon: 39.3083, cx: 1500, cz: 7500 },
  { id: 'maden', name: 'Maden', lat: 38.3932, lon: 39.6702, cx: 7800, cz: 7500 },
  { id: 'kovancilar', name: 'Kovancılar', lat: 38.7189, lon: 39.8659, cx: 10200, cz: -1500 },
  { id: 'palu', name: 'Palu', lat: 38.6935, lon: 39.9289, cx: 15500, cz: -1500, from: 'kovancilar' },
  { id: 'alacakaya', name: 'Alacakaya', lat: 38.4622, lon: 39.8625, cx: 10600, cz: 3800, from: 'kovancilar' },
  { id: 'aricak', name: 'Arıcak', lat: 38.5634, lon: 40.1345, cx: 16000, cz: 3800, from: 'palu' },
  { id: 'karakocan', name: 'Karakoçan', lat: 38.9564, lon: 40.038, cx: 13000, cz: -6500, from: 'kovancilar' },
]
export const HALF = 1400
