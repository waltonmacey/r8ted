// Every catalog, bundled into one file of its own. Only catalogLoader imports
// this, and only with import(), so the catalogs stay out of the first download.

const modules = import.meta.glob('../catalogs/*.json', { eager: true })

export default Object.values(modules)
  .map((m) => m.default || m)
  .filter((c) => c && c.id && Array.isArray(c.items))
