import { App, Notice, Plugin, PluginSettingTab, Setting, TFile } from 'obsidian';
import {
	searchMovieKOBIS,
	getMovieInfoKOBIS,
	searchMovieTMDB,
	mergeMovieMetadata,
	buildUpdatedFrontmatterContent,
	escapeHtml,
	cleanTitle,
} from './src/movieService';
import { getLocaleMessage, type LocaleMessages } from './src/localeService';

export interface MovieMetadata {
	movieCd: string;
	title: string;
	titleEn: string;
	director: string;
	actors: string;
	genre: string;
	releaseDate: string;
	runtime: number;
	nation: string;
	company: string;
	poster: string;
	tmdbId: number;
	tmdbRating: number;
	tmdbVotes: number;
	overview: string;
	genreAlt: string;
	actorsArray: Array<{ peopleNm: string; peopleNmEn: string; cast: string; castEn: string }>;
}

export interface CustomField {
	key: string;
	value: string;
}

export interface ToggleField {
	key: string;
	value: string | number;
	enabled: boolean;
}

interface KoreanMovieSearchSettings {
	KOBIS_API_KEY: string;
	TMDB_API_KEY: string;
	customFields: CustomField[];
	defaultFrontmatterFields: ToggleField[];
	limitActors: number;
	useHighResPoster: boolean;
	tmdbLanguage: 'ko-KR' | 'en-US';
}

const DEFAULT_SETTINGS: KoreanMovieSearchSettings = {
	KOBIS_API_KEY: '',
	TMDB_API_KEY: '',
	customFields: [],
	defaultFrontmatterFields: [
		{ key: 'myRate', value: 0, enabled: true },
		{ key: 'watchStatus', value: '보고싶음', enabled: true },
		{ key: 'watchDate', value: new Date().toISOString().split('T')[0], enabled: true },
		{ key: 'tmdbRating', value: 0, enabled: false },
		{ key: 'tmdbVotes', value: 0, enabled: false },
		{ key: 'overview', value: '', enabled: false },
	],
	limitActors: 5,
	useHighResPoster: false,
	tmdbLanguage: 'ko-KR',
};

export default class KoreanMovieSearchPlugin extends Plugin {
	settings: KoreanMovieSearchSettings;

	setFrontmatterDataToFile = async (file: TFile, movieInfo: MovieMetadata) => {
		const fileManager = this.app.fileManager;
		const newPath = await buildUpdatedFrontmatterContent(
			fileManager,
			file,
			movieInfo,
			this.settings.customFields,
			this.settings.defaultFrontmatterFields,
			this.settings.limitActors,
			file.path
		);

		if (!newPath) {
			new Notice(getLocaleMessage('updateFrontmatterError'));
			return;
		}

		try {
			await this.app.vault.rename(file, newPath);
			new Notice(getLocaleMessage('updateMovieInfoSuccess'));
		} catch (error) {
			new Notice(getLocaleMessage('updateMovieInfoError'));
			console.error('File rename error:', error);
		}
	};

	updateMovieFrontmatter = async (
		title: string,
		year: string | null,
		KOBIS_KEY: string,
		TMDB_KEY: string,
		file: TFile
	) => {
		try {
			// Stage 1: Search KOBIS by title with optional year
			const searchResult = await searchMovieKOBIS(title, KOBIS_KEY, year);
			if (!searchResult) return;

			// Stage 2: Get detailed info from KOBIS
			const kobisData = await getMovieInfoKOBIS(searchResult.movieCd, KOBIS_KEY);
			if (!kobisData) return;

			// Stage 3: Search TMDB (optional)
			let tmdbData = null;
			if (TMDB_KEY) {
				tmdbData = await searchMovieTMDB(
					kobisData.movieNm,
					kobisData.prdtYear,
					TMDB_KEY,
					this.settings.tmdbLanguage
				);
			}

			// Stage 4: Merge metadata
			const movieInfo = mergeMovieMetadata(kobisData, tmdbData, this.settings.useHighResPoster);

			// Stage 5: Update frontmatter
			new Notice(getLocaleMessage('updateMovieInfoProcessing'));
			await this.setFrontmatterDataToFile(file, movieInfo);
		} catch (error) {
			new Notice(getLocaleMessage('updateMovieInfoProcessingError'));
			console.error('Movie frontmatter update error:', error);
		}
	};

	handleMovieInfoEntry = async () => {
		const file = this.app.workspace.getActiveFile();
		const KOBIS_KEY = this.settings.KOBIS_API_KEY;
		const TMDB_KEY = this.settings.TMDB_API_KEY;

		if (!KOBIS_KEY) {
			new Notice(getLocaleMessage('KOBISAPIKeyNotSet'));
			return;
		}

		if (file && file.extension === 'md') {
			const rawTitle = file.basename;
			const { cleanedTitle, year } = cleanTitle(rawTitle);
			await this.updateMovieFrontmatter(cleanedTitle, year, KOBIS_KEY, TMDB_KEY, file);
		}
	};

	async onload() {
		await this.loadSettings();

		const ribbonIconEl = this.addRibbonIcon('film', 'Automatic movie information entry', async () => {
			await this.handleMovieInfoEntry();
		});

		this.addCommand({
			id: 'korean-movie-search-update-frontmatter',
			name: 'Update movie frontmatter',
			callback: async () => {
				await this.handleMovieInfoEntry();
			},
		});

		ribbonIconEl.addClass('korean-movie-search-ribbon-class');

		this.addSettingTab(new KoreanMovieSearchSettingTab(this.app, this));
	}

	onunload() {}

	async loadSettings() {
		const loaded = (await this.loadData()) as KoreanMovieSearchSettings;
		this.settings = {
			...DEFAULT_SETTINGS,
			...loaded,
			defaultFrontmatterFields: loaded?.defaultFrontmatterFields ?? DEFAULT_SETTINGS.defaultFrontmatterFields,
			customFields: loaded?.customFields ?? DEFAULT_SETTINGS.customFields,
		};
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

class KoreanMovieSearchSettingTab extends PluginSettingTab {
	plugin: KoreanMovieSearchPlugin;
	private kobisApiKeyInput = '';
	private tmdbApiKeyInput = '';

	constructor(app: App, plugin: KoreanMovieSearchPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		// KOBIS API Key
		new Setting(containerEl)
			.setName('KOBIS API key')
			.setDesc(getLocaleMessage('KOBISAPIKeyEnter'))
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setPlaceholder('Enter KOBIS API key...')
					.setValue(this.plugin.settings.KOBIS_API_KEY)
					.onChange((value) => {
						this.kobisApiKeyInput = value;
					});
			})
			.addButton((btn) =>
				btn
					.setButtonText('save')
					.setCta()
					.onClick(async () => {
						this.plugin.settings.KOBIS_API_KEY = this.kobisApiKeyInput;
						try {
							await this.plugin.saveSettings();
							new Notice(getLocaleMessage('KOBISAPIkeySaved'));
						} catch (error) {
							new Notice(getLocaleMessage('APIkeyError'));
							console.error('Failed to save KOBIS API key:', error);
						}
					})
			);

		// TMDB API Key
		new Setting(containerEl)
			.setName('TMDB API key (Optional)')
			.setDesc(getLocaleMessage('TMDBAPIKeyEnter'))
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setPlaceholder('Enter TMDB API key...')
					.setValue(this.plugin.settings.TMDB_API_KEY)
					.onChange((value) => {
						this.tmdbApiKeyInput = value;
					});
			})
			.addButton((btn) =>
				btn
					.setButtonText('save')
					.setCta()
					.onClick(async () => {
						this.plugin.settings.TMDB_API_KEY = this.tmdbApiKeyInput;
						try {
							await this.plugin.saveSettings();
							new Notice(getLocaleMessage('TMDBAPIkeySaved'));
						} catch (error) {
							new Notice(getLocaleMessage('APIkeyError'));
							console.error('Failed to save TMDB API key:', error);
						}
					})
			);

		// Metadata Fields Section
		new Setting(containerEl).setName('📋 Metadata Fields').setHeading();

		this.plugin.settings.defaultFrontmatterFields.forEach((f, index) => {
			new Setting(containerEl)
				.setName(getLocaleMessage(`include_${f.key}` as keyof LocaleMessages))
				.setDesc(getLocaleMessage(`include_${f.key}` as keyof LocaleMessages, true))
				.addToggle((t) => {
					t.setValue(f.enabled).onChange(async (value) => {
						this.plugin.settings.defaultFrontmatterFields[index].enabled = value;
						await this.plugin.saveSettings();
					});
				});
		});

		// Display Options
		new Setting(containerEl).setName('⚙️ Display Options').setHeading();

		new Setting(containerEl)
			.setName(getLocaleMessage('limitActors'))
			.setDesc(getLocaleMessage('limitActors', true))
			.addSlider((slider) => {
				slider
					.setLimits(1, 10, 1)
					.setValue(this.plugin.settings.limitActors)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.limitActors = value;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName(getLocaleMessage('useHighResPoster'))
			.setDesc(getLocaleMessage('useHighResPoster', true))
			.addToggle((t) => {
				t.setValue(this.plugin.settings.useHighResPoster).onChange(async (value) => {
					this.plugin.settings.useHighResPoster = value;
					await this.plugin.saveSettings();
				});
			});

		// Custom Frontmatter Fields
		new Setting(containerEl).setName(getLocaleMessage('customFrontmatter')).setHeading();

		this.plugin.settings.customFields.forEach((f, index) => {
			new Setting(containerEl)
				.setName(`Field ${index + 1}`)
				.addText((text) =>
					text
						.setPlaceholder('key')
						.setValue(escapeHtml(f.key))
						.onChange(async (value) => {
							this.plugin.settings.customFields[index].key = value;
							await this.plugin.saveSettings();
						})
				)
				.addText((text) =>
					text
						.setPlaceholder('value')
						.setValue(escapeHtml(f.value))
						.onChange(async (value) => {
							this.plugin.settings.customFields[index].value = value;
							await this.plugin.saveSettings();
						})
				)
				.addExtraButton((button) => {
					button
						.setIcon('trash')
						.setTooltip('Remove field')
						.onClick(async () => {
							this.plugin.settings.customFields.splice(index, 1);
							await this.plugin.saveSettings();
							this.display();
						});
				});
		});

		new Setting(containerEl).addButton((button) => {
			button.setButtonText('➕ Add').onClick(async () => {
				this.plugin.settings.customFields.push({ key: '', value: '' });
				await this.plugin.saveSettings();
				this.display();
			});
		});
	}
}
