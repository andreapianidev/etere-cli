// Takes the boards of Etere Studio and Etere DIY, both beside this repository, into src/boards.json: how the simulator wires each one.
//   node scripts/boards.mjs > src/boards.json
const { boards } = await import(new URL('../../../EtereStudio/engine/boards.mjs', import.meta.url));
console.log(JSON.stringify(Object.fromEntries(Object.values(boards).map(({ key, title, devices, turned, encoder, push, keys, halves, touch, mono }) =>
  [key, { title, devices, turned, encoder, push, keys: keys.map(({ name, pin }) => ({ name, pin })), halves, touch, mono }])), null, 1));
