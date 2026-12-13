/**
 * Minimal region knowledge used when the model cannot tell us the market
 * language, and to pass a valid `country` boost to Tavily (it rejects unknown
 * values with a 400, so we only send countries we know).
 */
interface RegionInfo {
	country: string;
	language: string;
}

const REGIONS: Record<string, RegionInfo> = {
	france: { language: "fr", country: "france" },
	belgium: { language: "fr", country: "belgium" },
	switzerland: { language: "fr", country: "switzerland" },
	canada: { language: "en", country: "canada" },
	germany: { language: "de", country: "germany" },
	austria: { language: "de", country: "austria" },
	spain: { language: "es", country: "spain" },
	mexico: { language: "es", country: "mexico" },
	argentina: { language: "es", country: "argentina" },
	colombia: { language: "es", country: "colombia" },
	italy: { language: "it", country: "italy" },
	portugal: { language: "pt", country: "portugal" },
	brazil: { language: "pt", country: "brazil" },
	netherlands: { language: "nl", country: "netherlands" },
	poland: { language: "pl", country: "poland" },
	sweden: { language: "sv", country: "sweden" },
	japan: { language: "ja", country: "japan" },
	"south korea": { language: "ko", country: "south korea" },
	india: { language: "en", country: "india" },
	"united kingdom": { language: "en", country: "united kingdom" },
	ireland: { language: "en", country: "ireland" },
	"united states": { language: "en", country: "united states" },
	australia: { language: "en", country: "australia" },
	"new zealand": { language: "en", country: "new zealand" },
	nigeria: { language: "en", country: "nigeria" },
	kenya: { language: "en", country: "kenya" },
	"south africa": { language: "en", country: "south africa" },
	singapore: { language: "en", country: "singapore" },
	morocco: { language: "fr", country: "morocco" },
	turkey: { language: "tr", country: "turkey" },
};

const ALIASES: Record<string, string> = {
	uk: "united kingdom",
	"great britain": "united kingdom",
	england: "united kingdom",
	us: "united states",
	usa: "united states",
	"united states of america": "united states",
	america: "united states",
	deutschland: "germany",
	españa: "spain",
	espana: "spain",
	italia: "italy",
	brasil: "brazil",
	korea: "south korea",
};

export function lookupRegion(region: string): RegionInfo | undefined {
	const key = region.trim().toLowerCase();
	return REGIONS[ALIASES[key] ?? key];
}

/** Best guess of the market language; English when unknown. */
export function guessMarketLanguage(region: string): string {
	return lookupRegion(region)?.language ?? "en";
}
