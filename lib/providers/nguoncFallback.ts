import type { UnifiedMovie, UnifiedMovieDetail, UnifiedServer } from '@/types/movie';
import { compactMovieTitle } from '../movieIdentity';

// Snapshot verified against the two NguonC film endpoints on 2026-12-15.
// Live responses take priority so new episodes can appear without a release.
function group(serverName: string, links: string[], defaultHost = '12'): UnifiedServer {
  return {
    serverName,
    items: links.map((link, index) => {
      const [host, hash] = link.includes(':') ? link.split(':') : [defaultHost, link];
      return {
        name: String(index + 1),
        slug: 'tap-' + (index + 1),
        embed: 'https://embed' + host + '.streamc.xyz/embed.php?hash=' + hash,
      };
    }),
  };
}

const seasons = [
  {
    id: 'c9c10e15bf0575c599ce161447d0a183', name: 'Tín Hiệu (Phần 1)', originName: 'Signal (Season 1)', slug: 'tin-hieu-phan-1',
    year: 2016, quality: 'HD', lang: 'Vietsub', source: 'nguonc', country: ['Hàn Quốc'],
    posterUrl: 'https://img.nguonc.com/images/img-1fdac16f7743dccad09cf4fdd7c628b2e13eb29a9ad7a7d74063cce7ccc4da34.jpg',
    thumbUrl: '', episodeCurrent: 'Hoàn tất (16/16)', totalEpisodes: 16,
    description: 'Hai điều tra viên ở hai thời điểm khác nhau liên lạc qua bộ đàm để giải những vụ án tồn đọng.',
    episodes: [group('Vietsub #1', [
      'eec92f8ed53c8a871affd7f9e8e633f6', '9bf1ae6f783d226b80a2ccb5916ccec2',
      'febd4097e0f51d4512258d3e6a7f9ac4', 'fc06283beeb22dcdbea641a5d7d4338b',
      '392a77aa76c563f84e1fd862b701b7db', '833f08969f36360bc6cb0a5f625da900',
      'aad7ec111f5271a17c5b23dc00d676e2', 'ad0737918481273b459aec0bfb84b6a0',
      '55f2b5a66c8875a812f6326090e5dac4', '6b056a6f9c98a41cef6327946cef29b5',
      'da94168d962084f32ffe93b2d0e88521', 'dc567cc8c640e87600d6a84b4b9ac5c5',
      'f2b63a8ca0e00e98554f392d81193b90', '7c47a1ee9226665b3ac86e57a57e6767',
      '9060899a303f530dbf7013e85a05902d', '4bdc64e389e4cf338b8dedbe4c645e13',
    ])],
  },
  {
    id: 'd40031c3a5236b7bf6999aa45a42a001', name: 'Tín Hiệu (Phần 2)', originName: 'Signal (Season 2)', slug: 'tin-hieu-phan-2',
    year: 2026, quality: 'HD', lang: 'Vietsub + Thuyết Minh', source: 'nguonc', country: ['Hàn Quốc'],
    posterUrl: 'https://img.nguonc.com/images/img-0a0d4fdf683765de3b9aab9d9e5dc3a92257f6ea90bd6b28c3aeaed156fd1816.png',
    thumbUrl: '', episodeCurrent: 'Tập 4', totalEpisodes: 8,
    description: 'Các thám tử tiếp tục đối mặt với những vụ án gắn liền với tín hiệu vô tuyến xuyên thời gian.',
    episodes: [
      group('Vietsub #1', [
        '1:2f43aa8f039810a7a2a40c8a91670792', '18:4013b0ecf136a3ceecd80a3391cb3252',
        '58f6ec35e48bee29b93eb1e90b380edf', '14:9dca66009e43063302ce6a436516c553',
      ]),
      group('Thuyết minh #1', [
        '18:876fd090cce98928713749bfce032366', '1:a5d6914990077a6ce99c937095f1297c',
        '5cbe12e9cbc00cc41506bb01f5e1b3fa', '2:40a20848645eaa20402a907de76d4bed',
      ]),
    ],
  },
] satisfies UnifiedMovieDetail[];

export function fallbackDetail(slug: string): UnifiedMovieDetail | null {
  return seasons.find(movie => movie.slug === slug) ?? null;
}

export function fallbackSearch(keyword: string): UnifiedMovie[] {
  const term = compactMovieTitle(keyword);
  if (term.length < 4) return [];
  return seasons.filter(movie => [movie.name, movie.originName].some(name => compactMovieTitle(name).includes(term)))
    .map(({ id, name, originName, slug, year, quality, lang, source, country, posterUrl, thumbUrl, episodeCurrent }) =>
      ({ id, name, originName, slug, year, quality, lang, source, country, posterUrl, thumbUrl, episodeCurrent }));
}
