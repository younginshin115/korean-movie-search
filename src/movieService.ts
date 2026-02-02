import { getLocaleMessage } from './localeService';
import { requestUrl, Notice, FileManager, TFile, normalizePath } from 'obsidian';
import type { MovieMetadata, CustomField, ToggleField } from '../main';
import moment from 'moment';

// KOBIS API
const KOBIS_SEARCH_URL = 'http://www.kobis.or.kr/kobisopenapi/webservice/rest/movie/searchMovieList.json';
const KOBIS_DETAIL_URL = 'http://www.kobis.or.kr/kobisopenapi/webservice/rest/movie/searchMovieInfo.json';

// TMDB API
const TMDB_SEARCH_URL = 'https://api.themoviedb.org/3/search/movie';
const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/';

// KOBIS Response Interfaces
export interface KOBISSearchResult {
	movieCd: string;
	movieNm: string;
	movieNmEn: string;
	prdtYear: string;
	openDt: string;
	typeNm: string;
	nationAlt: string;
	genreAlt: string;
	repNationNm: string;
	repGenreNm: string;
}

export interface KOBISSearchResponse {
	movieListResult: {
		movieList: KOBISSearchResult[];
		totCnt: number;
		source: string;
	};
}

export interface KOBISMovieInfo {
	movieCd: string;
	movieNm: string;
	movieNmEn: string;
	showTm: string;
	prdtYear: string;
	openDt: string;
	typeNm: string;
	nations: Array<{ nationNm: string }>;
	genres: Array<{ genreNm: string }>;
	directors: Array<{ peopleNm: string; peopleNmEn: string }>;
	actors: Array<{
		peopleNm: string;
		peopleNmEn: string;
		cast: string;
		castEn: string;
	}>;
	companys: Array<{
		companyCd: string;
		companyNm: string;
		companyNmEn: string;
		companyPartNm: string;
	}>;
}

export interface KOBISDetailResponse {
	movieInfoResult: {
		movieInfo: KOBISMovieInfo;
		source: string;
	};
}

// TMDB Response Interfaces
export interface TMDBSearchResult {
	id: number;
	title: string;
	original_title: string;
	release_date: string;
	poster_path: string;
	backdrop_path: string;
	overview: string;
	popularity: number;
	vote_average: number;
	vote_count: number;
	genre_ids: number[];
}

export interface TMDBSearchResponse {
	page: number;
	results: TMDBSearchResult[];
	total_pages: number;
	total_results: number;
}

// Helper Functions
export function cleanTitle(title: string): { cleanedTitle: string; year: string | null } {
	// Extract year from title (e.g., "올드보이 (2003)" or "올드보이 2003")
	const yearMatch = title.match(/\(?\d{4}\)?/);
	const year = yearMatch ? yearMatch[0].replace(/[()]/g, '') : null;

	const cleanedTitle = title
		.replace(/\(.*\)/gi, '') // Remove parentheses
		.replace(/\[.*]/gi, '') // Remove brackets
		.replace(/\d{4}/g, '') // Remove year markers
		.replace(':', '\uFF1A') // Convert : to fullwidth :
		.replace('?', '\uFF1F') // Convert ? to fullwidth ?
		.trim();

	return { cleanedTitle, year };
}

function formatDate(dateStr: string): string {
	if (!dateStr || dateStr.length !== 8) return '';
	return `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
}

function buildPosterURL(posterPath: string, size: 'w342' | 'w500' = 'w500'): string {
	if (!posterPath) return '';
	return `${TMDB_IMAGE_BASE_URL}${size}${posterPath}`;
}

// KOBIS API Functions
export async function searchMovieKOBIS(
	title: string,
	apiKey: string,
	preferredYear?: string | null
): Promise<KOBISSearchResult | null> {
	try {
		const params = new URLSearchParams({
			key: apiKey,
			movieNm: title,
		});

		const response = await requestUrl({
			url: `${KOBIS_SEARCH_URL}?${params.toString()}`,
		});

		const data = response.json as KOBISSearchResponse;
		const movieList = data.movieListResult?.movieList;

		if (!movieList || movieList.length === 0) {
			new Notice(getLocaleMessage('SearchMovieTitleError'));
			return null;
		}

		// If only one result, return it
		if (movieList.length === 1) {
			return movieList[0];
		}

		// Multiple results: smart selection
		let selectedMovie: KOBISSearchResult;

		if (preferredYear) {
			// Try to find movie with matching year
			const yearMatch = movieList.find((m) => m.prdtYear === preferredYear);
			if (yearMatch) {
				selectedMovie = yearMatch;
				new Notice(`Found ${movieList.length} results, selected ${preferredYear} version`);
			} else {
				// No exact year match, pick most recent
				selectedMovie = movieList.reduce((latest, current) =>
					parseInt(current.prdtYear) > parseInt(latest.prdtYear) ? current : latest
				);
				new Notice(`Found ${movieList.length} results, selected most recent (${selectedMovie.prdtYear})`);
			}
		} else {
			// No year specified, pick most recent
			selectedMovie = movieList.reduce((latest, current) =>
				parseInt(current.prdtYear) > parseInt(latest.prdtYear) ? current : latest
			);
			new Notice(`Found ${movieList.length} results, selected most recent (${selectedMovie.prdtYear})`);
		}

		return selectedMovie;
	} catch (error) {
		new Notice(getLocaleMessage('SearchMovieError'));
		console.error('KOBIS search error:', error);
		return null;
	}
}

export async function getMovieInfoKOBIS(movieCd: string, apiKey: string): Promise<KOBISMovieInfo | null> {
	try {
		const params = new URLSearchParams({
			key: apiKey,
			movieCd: movieCd,
		});

		const response = await requestUrl({
			url: `${KOBIS_DETAIL_URL}?${params.toString()}`,
		});

		const data = response.json as KOBISDetailResponse;
		const movieInfo = data.movieInfoResult?.movieInfo;

		if (!movieInfo) {
			new Notice(getLocaleMessage('SearchMovieFetchingError'));
			return null;
		}

		return movieInfo;
	} catch (error) {
		new Notice(getLocaleMessage('SearchMovieFetchingError'));
		console.error('KOBIS detail error:', error);
		return null;
	}
}

// TMDB API Functions
export async function searchMovieTMDB(
	title: string,
	year: string,
	apiKey: string,
	language: 'ko-KR' | 'en-US' = 'ko-KR'
): Promise<TMDBSearchResult | null> {
	if (!apiKey) return null; // TMDB is optional

	try {
		const params = new URLSearchParams({
			api_key: apiKey,
			query: title,
			language: language,
			include_adult: 'false',
		});

		if (year) {
			params.append('year', year);
		}

		const response = await requestUrl({
			url: `${TMDB_SEARCH_URL}?${params.toString()}`,
		});

		const data = response.json as TMDBSearchResponse;
		const results = data.results;

		if (!results || results.length === 0) {
			return null; // No match found, but not an error
		}

		// Return result with highest popularity if year matches
		if (year) {
			const yearNum = parseInt(year);
			const matchingResults = results.filter((r) => {
				if (!r.release_date) return false;
				const releaseYear = parseInt(r.release_date.slice(0, 4));
				return Math.abs(releaseYear - yearNum) <= 1; // ±1 year tolerance
			});

			if (matchingResults.length > 0) {
				return matchingResults[0];
			}
		}

		return results[0]; // Return first result if no year match
	} catch (error) {
		console.error('TMDB search error:', error);
		return null; // TMDB failure is not critical
	}
}

// Merge Metadata
export function mergeMovieMetadata(
	kobisData: KOBISMovieInfo,
	tmdbData: TMDBSearchResult | null,
	useHighResPoster: boolean
): MovieMetadata {
	const posterSize = useHighResPoster ? 'w500' : 'w342';

	// Create genreAlt from genres array
	const genreAlt = kobisData.genres.map((g) => g.genreNm).join(',');

	return {
		movieCd: kobisData.movieCd,
		title: kobisData.movieNm,
		titleEn: kobisData.movieNmEn,
		director: kobisData.directors.length > 0 ? kobisData.directors[0].peopleNm : '',
		actors: '', // Will be formatted in buildUpdatedFrontmatterContent
		genre: kobisData.genres.length > 0 ? kobisData.genres[0].genreNm : '',
		releaseDate: formatDate(kobisData.openDt),
		runtime: parseInt(kobisData.showTm) || 0,
		nation: kobisData.nations.length > 0 ? kobisData.nations[0].nationNm : '',
		company: kobisData.companys.find((c) => c.companyPartNm === '제작사')?.companyNm || '',
		poster: tmdbData ? buildPosterURL(tmdbData.poster_path, posterSize) : '',
		tmdbId: tmdbData?.id || 0,
		tmdbRating: tmdbData?.vote_average || 0,
		tmdbVotes: tmdbData?.vote_count || 0,
		overview: tmdbData?.overview || '',
		genreAlt: genreAlt,
		actorsArray: kobisData.actors, // Store full array for processing
	};
}

// Build Frontmatter Content
export const buildUpdatedFrontmatterContent = async (
	fileManager: FileManager,
	file: TFile,
	movieInfo: MovieMetadata,
	custom: CustomField[],
	toggleFields: ToggleField[],
	limitActors: number,
	path: string
) => {
	try {
		// Format actors (limit to top N)
		const actorsList = movieInfo.actorsArray
			.slice(0, limitActors)
			.map((a) => a.peopleNm)
			.join(', ');

		// Generate tags from genres
		const genreTags = movieInfo.genreAlt
			.split(',')
			.map((g) => g.trim())
			.filter((g) => g.length > 0);

		await fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
			// Core fields
			frontmatter.tags = genreTags;
			frontmatter.title = movieInfo.title;
			frontmatter.titleEn = movieInfo.titleEn;
			frontmatter.director = movieInfo.director;
			frontmatter.actors = actorsList;
			frontmatter.genre = movieInfo.genre;
			frontmatter.releaseDate = movieInfo.releaseDate;
			frontmatter.runtime = movieInfo.runtime;
			frontmatter.nation = movieInfo.nation;
			frontmatter.company = movieInfo.company;
			frontmatter.poster = movieInfo.poster;
			frontmatter.movieCd = movieInfo.movieCd;
			if (movieInfo.tmdbId) {
				frontmatter.tmdbId = movieInfo.tmdbId;
			}

			// Optional toggle fields
			toggleFields.forEach((toggle) => {
				if (toggle.enabled && toggle.key.trim()) {
					if (toggle.key === 'watchDate') {
						frontmatter[toggle.key] = moment().format('YYYY-MM-DD');
					} else if (toggle.key === 'tmdbRating' && movieInfo.tmdbId) {
						frontmatter[toggle.key] = movieInfo.tmdbRating;
					} else if (toggle.key === 'tmdbVotes' && movieInfo.tmdbId) {
						frontmatter[toggle.key] = movieInfo.tmdbVotes;
					} else if (toggle.key === 'overview' && movieInfo.overview) {
						frontmatter[toggle.key] = movieInfo.overview;
					} else {
						frontmatter[toggle.key] = toggle.value;
					}
				}
			});

			// Custom fields
			custom.forEach((item) => {
				if (item.key.trim()) {
					frontmatter[item.key.trim()] = item.value;
				}
			});
		});

		// Build safe filename
		const folderPath = path.substring(0, path.lastIndexOf('/'));
		const safeTitle = setSafeTitle(movieInfo.title);
		return normalizePath(`${folderPath}/${safeTitle}.md`);
	} catch (error) {
		new Notice(getLocaleMessage('updateFrontmatterError'));
		console.error('Frontmatter building error:', error);
		throw error;
	}
};

const setSafeTitle = (title: string): string => {
	return title.replace(/[\\/:*?"<>|]/g, '_');
};

export const escapeHtml = (str: string): string => {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#039;');
};
