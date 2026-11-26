import { type McpTool } from '../../tool.js';
import {
  find_implementations,
  get_class_members,
  get_hierarchy,
  get_symbol_details,
} from '../symbols/navigation.js';
import { prepare_edit } from '../symbols/prepare-edit.js';
import { get_symbol_body, semantic_neighbors } from '../symbols/read.js';
import { find_references, trace_usage } from '../symbols/references.js';

export const symbolTools: McpTool[] = [
  get_symbol_details,
  get_class_members,
  find_references,
  get_hierarchy,
  find_implementations,
  trace_usage,
  get_symbol_body,
  prepare_edit,
  semantic_neighbors,
];
