import { createContext, useContext } from 'react';
import type { CatalogSkill } from './skillCatalog';

export const SkillCatalogContext = createContext<Record<string, CatalogSkill>>({});

export function useKnownSkills() {
  return useContext(SkillCatalogContext);
}
