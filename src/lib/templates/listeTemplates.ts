export type ListeTemplateId = 'standard' | 'tapis' | 'logi' | 'medical' | 'boissons'; 
 
export interface ListeTemplateDef { 
  id: ListeTemplateId; 
  label: string; 
  description: string; 
  exampleFile?: string; 
  deviseParDefaut: 'CNY' | 'USD' | 'EUR'; 
} 
 
export const LISTE_TEMPLATES: ListeTemplateDef[] = [ 
  { id: 'standard', label: 'Standard', description: 'Liste prix generic', deviseParDefaut: 'CNY' }, 
  { id: 'tapis', label: 'Tapis', description: 'Template metier tapis', deviseParDefaut: 'CNY' }, 
  { id: 'logi', label: 'Logistique', description: 'Template logistique', deviseParDefaut: 'CNY' }, 
  { id: 'medical', label: 'Medical', description: 'Template medical', deviseParDefaut: 'USD' }, 
  { 
    id: 'boissons', 
    label: 'Boissons', 
    description: 'Template boisson base sur boisson.xlsx', 
    exampleFile: 'example template/boisson.xlsx', 
    deviseParDefaut: 'USD', 
  }, 
];
