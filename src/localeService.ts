import { getLanguage } from 'obsidian';
import { koMessages } from '../locales/ko/messages';
import { enMessages } from '../locales/en/messages';

export interface LocaleMessages {
	KOBISAPIkeySaved: {
		message: string;
		description: string;
	};
	TMDBAPIkeySaved: {
		message: string;
		description: string;
	};
	APIkeyError: {
		message: string;
		description: string;
	};
	KOBISAPIKeyEnter: {
		message: string;
		description: string;
	};
	TMDBAPIKeyEnter: {
		message: string;
		description: string;
	};
	KOBISAPIKeyNotSet: {
		message: string;
		description: string;
	};
	include_myRate: {
		message: string;
		description: string;
	};
	include_watchStatus: {
		message: string;
		description: string;
	};
	include_watchDate: {
		message: string;
		description: string;
	};
	include_tmdbRating: {
		message: string;
		description: string;
	};
	include_tmdbVotes: {
		message: string;
		description: string;
	};
	include_overview: {
		message: string;
		description: string;
	};
	limitActors: {
		message: string;
		description: string;
	};
	useHighResPoster: {
		message: string;
		description: string;
	};
	customFrontmatter: {
		message: string;
		description: string;
	};
	updateMovieInfoProcessing: {
		message: string;
		description: string;
	};
	updateMovieInfoProcessingError: {
		message: string;
		description: string;
	};
	updateMovieInfoSuccess: {
		message: string;
		description: string;
	};
	updateMovieInfoError: {
		message: string;
		description: string;
	};
	updateFrontmatterError: {
		message: string;
		description: string;
	};
	SearchMovieError: {
		message: string;
		description: string;
	};
	SearchMovieTitleError: {
		message: string;
		description: string;
	};
	SearchMovieFetchingError: {
		message: string;
		description: string;
	};
	TMDBOptional: {
		message: string;
		description: string;
	};
}

const localeMap: Record<string, LocaleMessages> = {
	en: enMessages,
	ko: koMessages,
};

export const getLocaleMessage = (key: keyof LocaleMessages, description: boolean = false) => {
	const language = getLanguage();
	const userLocale = localeMap[language || 'en'];
	return description ? userLocale[key].description : userLocale[key].message;
};
