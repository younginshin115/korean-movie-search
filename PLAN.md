# Korean Movie Search Obsidian Plugin - Implementation Plan

## Overview

한국 영화 정보를 제목 기반으로 자동으로 옵시디언 노트에 가져오는 플러그인을 구현합니다. Korean-book-search 플러그인의 아키텍처를 참조하여 일관된 사용자 경험을 제공합니다.

**API 전략**:
- **KOBIS (영화진흥위원회)**: Primary source - 한국 영화 메타데이터
- **TMDB (The Movie Database)**: Secondary source - 포스터 이미지 및 평점

**참조 프로젝트**: `/Users/shin-young-in/korean-book-search`

---

## Project Structure

```
korean-movie-search/
├── main.ts                    # Main plugin class (update from sample)
├── manifest.json              # Update plugin metadata
├── src/
│   ├── movieService.ts       # NEW: Dual API integration (KOBIS + TMDB)
│   └── localeService.ts      # NEW: i18n support (copy pattern from book plugin)
└── locales/
    ├── ko/messages.ts        # NEW: Korean translations
    └── en/messages.ts        # NEW: English translations
```

---

## Core Features

1. **Title-based Search**: 파일명에서 영화 제목 추출 → 자동 검색
2. **Dual API Integration**: KOBIS에서 메타데이터 가져온 후 TMDB에서 포스터 매칭
3. **Frontmatter Auto-fill**: 검색 결과로 YAML frontmatter 자동 생성
4. **User Configuration**: API key 설정, 토글 가능한 필드, 커스텀 필드
5. **Localization**: 한국어/영어 메시지 지원

---

## API Integration Strategy

### Workflow
```
1. 파일명에서 영화 제목 추출 및 정제
   └─> cleanTitle() - 괄호, 연도, 특수문자 제거

2. KOBIS API로 한국 제목 검색 (Primary)
   └─> searchMovieKOBIS(title, apiKey)
   └─> Returns: movieCd, movieNm, prdtYear, openDt

3. KOBIS API로 상세 정보 가져오기
   └─> getMovieInfoKOBIS(movieCd, apiKey)
   └─> Returns: director, actors, genre, runtime, company 등

4. TMDB API로 포스터 검색 (Secondary)
   └─> searchMovieTMDB(koreanTitle, year, apiKey)
   └─> 제목 + 연도로 매칭 (±1년 허용)
   └─> Returns: poster_path, tmdbId, rating

5. 메타데이터 병합
   └─> mergeMovieMetadata(kobisData, tmdbData)
   └─> Returns: 완전한 MovieMetadata 객체

6. Frontmatter 업데이트 및 파일 이름 변경
```

### Fallback Strategy
- **TMDB 없음**: KOBIS 데이터만 사용 (poster 필드 비어있음)
- **KOBIS 없음**: TMDB만 사용 (덜 정확하지만 작동)
- **둘 다 실패**: 사용자에게 오류 알림

### Title Matching
- KOBIS의 한국 제목 + 개봉년도를 TMDB에서 검색
- 연도 일치도 확인 (±1년 허용)
- 여러 결과 시 popularity 높은 것 선택

---

## Metadata Fields

### Core Fields (항상 포함)
```yaml
tags: [액션, 스릴러]           # genreAlt에서 자동 생성
title: 기생충                  # movieNm (KOBIS)
titleEn: Parasite             # movieNmEn (KOBIS)
director: 봉준호               # directors[0].peopleNm (KOBIS)
actors: 송강호, 이선균, 조여정    # actors[0-4].peopleNm (KOBIS, 상위 5명)
genre: 드라마                  # genres[0].genreNm (KOBIS)
releaseDate: 2019-05-30       # openDt (KOBIS, YYYYMMDD → YYYY-MM-DD)
runtime: 131                   # showTm (KOBIS, 분)
nation: 한국                   # nations[0].nationNm (KOBIS)
company: CJ엔터테인먼트          # companys[제작사].companyNm (KOBIS)
poster: https://image.tmdb.org/t/p/w500/...  # TMDB poster URL
movieCd: 20184889             # KOBIS movie code
tmdbId: 496243                # TMDB ID (if found)
```

### Optional Toggleable Fields (설정에서 활성화)
```yaml
myRate: 0                     # 개인 평점 (0-10)
watchStatus: 보고싶음          # 상태: 보고싶음/보는중/봤음
watchDate: 2026-02-02         # 관람일 (자동으로 오늘 날짜)
tmdbRating: 8.5               # TMDB 평점
tmdbVotes: 15234              # TMDB 투표 수
overview: "영화 줄거리..."      # TMDB 줄거리 (한국어)
```

---

## Settings Configuration

```typescript
interface KoreanMovieSearchSettings {
  KOBIS_API_KEY: string;        // 필수
  TMDB_API_KEY: string;         // 선택 (포스터용)

  defaultFrontmatterFields: ToggleField[];  // 토글 가능한 필드들
  customFields: CustomField[];              // 사용자 정의 필드

  // Display Options
  limitActors: number;          // 배우 수 제한 (기본: 5)
  useHighResPoster: boolean;    // 고해상도 포스터 (w500 vs w342)
  tmdbLanguage: 'ko-KR' | 'en-US';  // TMDB 언어 설정
}
```

### Settings Tab Sections
1. **API Keys**: KOBIS, TMDB key 입력 (password type)
2. **Metadata Fields**: myRate, watchStatus 등 토글
3. **Display Options**: 배우 수 제한, 포스터 해상도
4. **Custom Fields**: 사용자 정의 필드 추가/삭제

---

## Implementation Steps

### Phase 1: Project Setup
1. Update [manifest.json](manifest.json) - plugin metadata
2. Create `src/` and `locales/` directories
3. Create locale files: `locales/ko/messages.ts`, `locales/en/messages.ts`
4. Create [src/localeService.ts](src/localeService.ts) - copy pattern from book plugin

### Phase 2: API Service Layer
5. Create [src/movieService.ts](src/movieService.ts):
   - KOBIS API integration (search, detail)
   - TMDB API integration (search, poster)
   - Title cleaning function
   - Metadata merging logic
   - Simple in-memory caching

### Phase 3: Main Plugin Logic
6. Update [main.ts](main.ts):
   - Define `MovieMetadata` interface
   - Define `KoreanMovieSearchSettings` interface
   - Implement `KoreanMovieSearchPlugin` class
   - Core functions: `handleMovieInfoEntry()`, `updateMovieFrontmatter()`, `setFrontmatterDataToFile()`
   - Add ribbon icon (film icon) and command palette entry

### Phase 4: Settings Tab
7. Create `KoreanMovieSearchSettingTab` class in [main.ts](main.ts):
   - API keys section (KOBIS, TMDB)
   - Toggle fields section
   - Display options
   - Custom fields (add/remove/edit)

### Phase 5: Frontmatter Building
8. Implement `buildUpdatedFrontmatterContent()` in [src/movieService.ts](src/movieService.ts):
   - Parse KOBIS + TMDB data
   - Generate tags from genres
   - Handle optional fields based on settings
   - Format dates (YYYYMMDD → YYYY-MM-DD)
   - Build safe filename

### Phase 6: Localization
9. Populate locale message files:
   - Error messages (movie not found, API error, etc.)
   - Setting descriptions
   - User notices

### Phase 7: Testing
10. Test with various movie titles:
    - Popular films: 기생충, 올드보이, 살인의 추억
    - Special characters: 범죄와의 전쟁: 나쁜놈들 전성시대
    - TMDB fallback scenarios
    - Error handling (missing API keys, network errors)

### Phase 8: Documentation
11. Update [README.md](README.md):
    - Plugin description
    - API key 발급 방법 (KOBIS, TMDB)
    - Usage instructions with screenshots
    - Configuration options

---

## Critical Files

### Files to Create
1. **[src/movieService.ts](src/movieService.ts)** - Core API integration
   - Functions: `cleanTitle()`, `searchMovieKOBIS()`, `getMovieInfoKOBIS()`, `searchMovieTMDB()`, `mergeMovieMetadata()`, `buildUpdatedFrontmatterContent()`
   - Handles all KOBIS and TMDB API calls
   - Implements title matching algorithm
   - Cache management

2. **[src/localeService.ts](src/localeService.ts)** - Localization
   - Function: `getLocaleMessage(key, description?)`
   - Detects Obsidian language setting
   - Returns appropriate message

3. **[locales/ko/messages.ts](locales/ko/messages.ts)** - Korean messages
4. **[locales/en/messages.ts](locales/en/messages.ts)** - English messages

### Files to Update
5. **[main.ts](main.ts)** - Main plugin class
   - Replace sample plugin code
   - Add `KoreanMovieSearchPlugin` class
   - Add `KoreanMovieSearchSettingTab` class
   - Implement all core plugin methods

6. **[manifest.json](manifest.json)** - Plugin metadata
   - Update: id → "korean-movie-search"
   - Update: name → "Korean Movie Search"
   - Update: description, author, authorUrl

---

## API Details

### KOBIS API
- **Search**: `http://www.kobis.or.kr/kobisopenapi/webservice/rest/movie/searchMovieList.json?key={key}&movieNm={title}`
- **Detail**: `http://www.kobis.or.kr/kobisopenapi/webservice/rest/movie/searchMovieInfo.json?key={key}&movieCd={movieCd}`
- **Auth**: Query parameter `key`
- **Rate Limit**: ~10,000 calls/day

### TMDB API
- **Search**: `https://api.themoviedb.org/3/search/movie?api_key={key}&query={title}&language=ko-KR&year={year}`
- **Image Base**: `https://image.tmdb.org/t/p/{size}/{poster_path}`
  - Sizes: `w342` (default), `w500` (high res), `original`
- **Auth**: Query parameter `api_key` or Bearer token
- **Rate Limit**: 40 requests/10 seconds

---

## Verification Plan

### End-to-End Test
1. Create test file: `기생충.md`
2. Click ribbon icon or use command: "Update movie frontmatter"
3. Verify frontmatter is populated with correct data:
   - Title, director, actors from KOBIS
   - Poster URL from TMDB
   - Release date formatted correctly
   - Tags generated from genres

### Edge Cases to Test
- Movie only in KOBIS (no TMDB match) → poster should be empty
- Movie only in TMDB (no KOBIS match) → should work with TMDB data
- Invalid movie title → show error notice
- Missing API keys → show configuration error
- Special characters in title → should clean and search correctly

### Build Verification
```bash
npm install
npm run build
# Check main.js is generated
# Test in Obsidian by copying to vault/.obsidian/plugins/korean-movie-search/
```

---

## Alternative Considerations

### KMDB (Korean Movie Database) as Single API?
- **URL**: https://www.kmdb.or.kr/
- **Pros**: Single API, official Korean Film Archive, includes posters
- **Cons**: Less documented, need to research API availability
- **Recommendation**: Consider for future version if KOBIS+TMDB becomes too complex

### Current Choice (KOBIS + TMDB)
- **Pros**: KOBIS is authoritative for Korean cinema, TMDB has excellent posters
- **Cons**: Requires two API keys, more complex matching logic
- **Decision**: Proceed with dual-API approach, make TMDB optional

---

## Open Questions for User

None - plan is ready to execute. All requirements are addressed:
- ✓ KOBIS API for Korean movie metadata
- ✓ TMDB API for poster images
- ✓ User input for API keys (both)
- ✓ Metadata fields selected based on book plugin pattern
- ✓ Architecture follows korean-book-search reference

The plan is comprehensive and ready for implementation.
