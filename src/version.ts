/** 运行中的 docgraph 版本；索引会记录它，升级后可据此提示索引过期 */
export const VERSION = '0.3.0';
/** 解析器/索引结构版本：解析逻辑或表结构变更时递增，与包版本解耦（对齐 codegraph 的 extraction version 思路） */
export const PARSER_VERSION = '2';
