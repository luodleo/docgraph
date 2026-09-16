export type DocKind = 'page' | 'controller' | 'flow' | 'sql' | 'overview' | 'task' | 'bug' | 'progress';
export type EntityKind = 'api' | 'table' | 'mq';

export interface DocRef {
  toPath: string;                       // 相对 .luodleo/ 的目标文档路径
  kind: 'related_flow' | 'multi_end' | 'overview_index';
  context: string;
}
export interface EntityOut {
  id: string;                           // 全局 id：api:<METHOD> <path> | table:<name> | mq:<name>
  kind: EntityKind;
  name: string;
  method?: string;
  apiPath?: string;
  defines: boolean;                     // true=定义方（Controller/SQL），false=引用方
}
export interface EdgeOut { from: string; to: string; kind: string; context: string; }
export interface IndexRow { toPath: string; domain?: string; status?: string; }
export interface ParsedDoc {
  name: string;
  desc: string;
  status?: string;                      // 临时文档的「状态」节区首行
  docRefs: DocRef[];
  entities: EntityOut[];
  edges: EdgeOut[];
  indexRows?: IndexRow[];               // 仅 overview 解析产出
}
export interface ParseCtx { domain?: string; }
