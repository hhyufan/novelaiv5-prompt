import { service } from '@mokidown/sdk';
import { normalizeRating, readFileRating, resolveFileRatingVisibility } from '../domain/parser.mjs';

export const VIEW_ID = 'novelaiv5.viewer';
export const FILE_PRESENTATION_ID = 'novelaiv5.rating';
export const extensions = ['naiv5'];

/** 对文档名和保存事件中的完整路径使用同一扩展名规则。 */
export const matches = (name) => /\.naiv5$/i.test(name ?? '');

/** 每次激活独立保存文档分级，文件列表和预览共享本次会话的可见性设置。 */
export const policy = service('presentation', async ({ api }) => {
  const config = await api.configuration.get();
  const ratings = new Map();
  let maxRatingLevel = normalizeRating(config.maxRatingLevel, 'R-15');

  /** 设置或正文分级变化后，让文件列表重新计算徽章和可见性。 */
  const refreshList = () => api.filePresentation.refresh(FILE_PRESENTATION_ID);
  /** 只刷新对应的文档预览，保留其他标签页的状态。 */
  const refresh = (id) => api.customEditors.refreshView(VIEW_ID, id);

  return {
    /** 文件筛选每次读取最新上限，无需重新注册提供者。 */
    get maxRatingLevel() {
      return maxRatingLevel;
    },
    /** 记录当前编辑快照的分级，仅在分级变化时通知文件列表。 */
    async visibility(id, content) {
      const rating = readFileRating(content);
      const changed = ratings.has(id) && ratings.get(id) !== rating;
      ratings.set(id, rating);
      if (changed) await refreshList();
      return { rating, ...resolveFileRatingVisibility(rating, maxRatingLevel) };
    },
    refreshList,
    refresh,
    /** 更新分级设置并刷新当前会话已渲染的预览。 */
    async configure(next) {
      maxRatingLevel = normalizeRating(next.maxRatingLevel, 'R-15');
      await Promise.all([refreshList(), ...Array.from(ratings.keys(), refresh)]);
    },
    /** 关闭文档后清除分级缓存，后续配置变更不会再刷新它。 */
    async prune(documents) {
      const ids = new Set(documents.filter((doc) => matches(doc.name)).map((doc) => doc.id));
      const before = ratings.size;
      for (const id of ratings.keys()) if (!ids.has(id)) ratings.delete(id);
      if (before !== ratings.size) await refreshList();
    },
  };
});
