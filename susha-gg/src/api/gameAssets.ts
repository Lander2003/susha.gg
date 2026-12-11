import { z } from "zod";

type Asset = { name: string; image: string };
export type GameAssets = { version: string; items: Record<string, Asset>; spells: Record<string, Asset>; runes: Record<string, Asset> };

// Riot includes legacy labels such as "lolpatch_7.20" alongside CDN versions.
const versionsSchema = z.array(z.string())
  .transform(versions => versions.filter(version => /^\d+\.\d+\.\d+$/.test(version)))
  .refine(versions => versions.length > 0, "No usable Data Dragon versions");
const itemSchema = z.object({ data: z.record(z.string(), z.object({ name: z.string() })) });
const spellSchema = z.object({ data: z.record(z.string(), z.object({ key: z.string(), name: z.string(), image: z.object({ full: z.string().regex(/^[\w.-]+$/) }) })) });
const runeSchema = z.array(z.object({ id: z.number(), name: z.string(), icon: z.string(), slots: z.array(z.object({ runes: z.array(z.object({ id: z.number(), name: z.string(), icon: z.string() })) })) }));
let versionsPromise: Promise<string[]> | null = null;
const assetsByPatch = new Map<string, Promise<GameAssets>>();

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Static game data is unavailable");
  return response.json();
}

function safeIcon(path: string) {
  return /^[\w./-]+$/.test(path) && !path.includes("..") ? `https://ddragon.leagueoflegends.com/cdn/img/${path}` : "";
}

function getVersions(): Promise<string[]> {
  if (!versionsPromise) versionsPromise = getJson("https://ddragon.leagueoflegends.com/api/versions.json").then(data => versionsSchema.parse(data)).catch(error => { versionsPromise = null; throw error; });
  return versionsPromise;
}

export async function getLatestDataDragonVersion(): Promise<string> {
  return (await getVersions())[0];
}

const championSchema = z.object({ data: z.record(z.string(), z.object({
  key: z.string().regex(/^\d+$/), name: z.string(), image: z.object({ full: z.string().regex(/^[\w.-]+$/) }),
})) });
let championsPromise: Promise<Record<number, Asset>> | null = null;

export function getChampionAssets(): Promise<Record<number, Asset>> {
  if (!championsPromise) championsPromise = getLatestDataDragonVersion().then(async version => {
    const base = `https://ddragon.leagueoflegends.com/cdn/${version}`;
    const champions = championSchema.parse(await getJson(`${base}/data/en_US/champion.json`));
    return Object.fromEntries(Object.values(champions.data).map(champion => [Number(champion.key), {
      name: champion.name, image: `${base}/img/champion/${champion.image.full}`,
    }]));
  }).catch(error => { championsPromise = null; throw error; });
  return championsPromise;
}

// Match versions include build numbers; Data Dragon versions are patch-based.
export function getGameAssets(gameVersion?: string | null): Promise<GameAssets> {
  const patch = gameVersion?.match(/^(\d+\.\d+)\./)?.[1] ?? "latest";
  const cached = assetsByPatch.get(patch);
  if (cached) return cached;
  const request = getVersions().then(async versions => {
    const version = versions.find(v => v.startsWith(`${patch}.`)) ?? versions[0];
    const base = `https://ddragon.leagueoflegends.com/cdn/${version}`;
    const [itemData, spellData, runeData] = await Promise.all([
      getJson(`${base}/data/en_US/item.json`).then(data => itemSchema.parse(data)).catch(() => ({ data: {} })),
      getJson(`${base}/data/en_US/summoner.json`).then(data => spellSchema.parse(data)).catch(() => ({ data: {} })),
      getJson(`${base}/data/en_US/runesReforged.json`).then(data => runeSchema.parse(data)).catch(() => []),
    ]);
    const items: Record<string, Asset> = {};
    const spells: Record<string, Asset> = {};
    const runes: Record<string, Asset> = {};
    for (const [id, item] of Object.entries(itemData.data)) if (/^\d+$/.test(id)) items[id] = { name: item.name, image: `${base}/img/item/${id}.png` };
    for (const spell of Object.values(spellData.data)) spells[spell.key] = { name: spell.name, image: `${base}/img/spell/${spell.image.full}` };
    for (const tree of runeData) {
      runes[tree.id] = { name: tree.name, image: safeIcon(tree.icon) };
      for (const slot of tree.slots) for (const rune of slot.runes) runes[rune.id] = { name: rune.name, image: safeIcon(rune.icon) };
    }
    return { version, items, spells, runes };
  }).catch(error => { assetsByPatch.delete(patch); throw error; });
  assetsByPatch.set(patch, request);
  return request;
}
