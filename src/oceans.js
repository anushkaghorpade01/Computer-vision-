/** Ocean and sea names (approximate label positions). [name, lat, lng, kind, zoom window in km of visible radius: [min, max]] */
const O = 'ocean', S = 'sea';
export const WATERS = [
  ['North Pacific Ocean', 30, -150, O, [2200, 7000]], ['South Pacific Ocean', -30, -130, O, [2200, 7000]], ['Pacific Ocean', 0, 178, O, [3500, 7000]],
  ['North Atlantic Ocean', 30, -42, O, [2200, 7000]], ['South Atlantic Ocean', -25, -15, O, [2200, 7000]], ['Indian Ocean', -20, 80, O, [2200, 7000]],
  ['Southern Ocean', -62, 60, O, [2200, 7000]], ['Arctic Ocean', 85, 0, O, [2200, 7000]],
  ['Mediterranean Sea', 35, 18, S, [250, 4500]], ['Caribbean Sea', 15, -75, S, [250, 4500]], ['Gulf of Mexico', 25, -90, S, [250, 4500]],
  ['North Sea', 56, 3, S, [150, 3000]], ['Baltic Sea', 58, 20, S, [150, 3000]], ['Black Sea', 43.5, 34, S, [150, 3500]], ['Red Sea', 20, 38, S, [150, 3500]],
  ['Arabian Sea', 15, 65, S, [250, 4500]], ['Bay of Bengal', 15, 88, S, [250, 4500]], ['South China Sea', 14, 114, S, [250, 4500]], ['East China Sea', 28, 125, S, [150, 3000]],
  ['Sea of Japan', 40, 134, S, [150, 3000]], ['Philippine Sea', 20, 132, S, [250, 4500]], ['Caspian Sea', 41, 51, S, [150, 3000]], ['Coral Sea', -17, 153, S, [250, 4500]],
  ['Tasman Sea', -38, 160, S, [250, 4500]], ['Norwegian Sea', 69, 3, S, [250, 4500]], ['Labrador Sea', 58, -52, S, [250, 4500]], ['Bering Sea', 58, -175, S, [250, 4500]],
  ['Persian Gulf', 27, 51, S, [80, 1800]], ['Gulf of Guinea', 3, 2, S, [250, 4500]], ['Mozambique Channel', -18, 41, S, [80, 2500]], ['Andaman Sea', 11, 96, S, [150, 3000]],
  ['Java Sea', -5, 110, S, [150, 3000]], ['Timor Sea', -11, 127, S, [150, 3000]], ['Sea of Okhotsk', 54, 150, S, [250, 4500]], ['Hudson Bay', 60, -85, S, [250, 4500]],
  ['Gulf of Alaska', 57, -145, S, [250, 4500]], ['Adriatic Sea', 43, 15, S, [60, 1500]], ['Aegean Sea', 38.5, 25, S, [60, 1500]], ['Irish Sea', 53.7, -4.8, S, [40, 1000]],
  ['Barents Sea', 74, 40, S, [250, 4500]], ['Beaufort Sea', 72, -135, S, [250, 4500]], ['Greenland Sea', 75, -5, S, [250, 4500]], ['Weddell Sea', -73, -45, S, [250, 4500]],
  ['Ross Sea', -76, -175, S, [250, 4500]], ['Gulf of Aden', 12, 48, S, [60, 2000]], ['Celebes Sea', 3, 122, S, [80, 2500]], ['Banda Sea', -6, 127, S, [80, 2500]],
  ['Yellow Sea', 36, 123, S, [60, 2000]], ['Bay of Biscay', 45, -4, S, [60, 2000]], ['Sargasso Sea', 28, -62, S, [250, 4500]], ['Gulf of Thailand', 9.5, 101, S, [60, 1800]],
  ['Tyrrhenian Sea', 40, 12, S, [60, 1500]], ['Ionian Sea', 38, 18, S, [60, 1500]], ['Sea of Marmara', 40.7, 28, S, [20, 400]], ['Gulf of California', 27, -111, S, [80, 2000]],
  ['Great Australian Bight', -34, 130, S, [80, 3000]], ['Arafura Sea', -9, 135, S, [80, 3000]], ['Celtic Sea', 50, -7, S, [60, 2000]], ['Labuk Sea', 0, 0, S, [0, 0]],
].filter((w) => w[4][1] > 0);
