import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type ProfileFieldBinding =
  | ""
  | "crm"
  | "assinatura_extenso"
  | "cirurgiao"
  | "auxiliar_1"
  | "auxiliar_2"
  | "anestesista";

export interface TemplateFieldSchema {
  key: string;
  label: string;
  occurrences: number;
  type: "text" | "textarea" | "date" | "number";
  required: boolean;
  profileField?: ProfileFieldBinding;
}

export interface MedicamentoOralItem {
  numero?: number;
  nome_dose: string;
  complemento?: string;
  posologia: string;
}

export interface ProntuarioDadosJson {
  campos: Record<string, string>;
  medicamentos_oral: MedicamentoOralItem[];
  normalizar_caixa_alta?: boolean;
}

export interface EquipePadrao {
  cirurgiao?: string;
  auxiliar_1?: string;
  auxiliar_2?: string;
  anestesista?: string;
  [key: string]: string | undefined;
}

export interface MedicationSnippet {
  id: string;
  titulo: string;
  nome_dose: string;
  complemento?: string;
  posologia: string;
}

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull().default(""),
    googleSub: text("google_sub"),
    passwordHash: text("password_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_google_sub_idx").on(table.googleSub)]
);

export const doctorProfiles = pgTable("doctor_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  crm: text("crm").notNull().default(""),
  assinaturaExtenso: text("assinatura_extenso").notNull().default(""),
  equipePadrao: jsonb("equipe_padrao").$type<EquipePadrao>().notNull().default({}),
  customPresets: jsonb("custom_presets").$type<Record<string, string | string[]>>().notNull().default({}),
  snippetsPersonalizados: jsonb("snippets_personalizados")
    .$type<MedicationSnippet[]>()
    .notNull()
    .default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    slug: text("slug").notNull(),
    categoria: text("categoria").notNull().default("geral"),
    versaoAtual: integer("versao_atual").notNull().default(1),
    formato: text("formato").notNull().default("odt"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("templates_user_updated_idx").on(table.userId, table.updatedAt)]
);

export const templateVersions = pgTable(
  "template_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    versao: integer("versao").notNull(),
    nomeArquivo: text("nome_arquivo").notNull(),
    formato: text("formato").notNull().default("odt"),
    conteudoBase64: text("conteudo_base64").notNull(),
    camposSchema: jsonb("campos_schema").$type<TemplateFieldSchema[]>().notNull().default([]),
    temPrescricao: boolean("tem_prescricao").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("template_versions_tpl_ver_idx").on(table.templateId, table.versao),
    index("template_versions_user_idx").on(table.userId),
  ]
);

export const prontuarios = pgTable(
  "prontuarios",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => templates.id, { onDelete: "restrict" }),
    templateVersao: integer("template_versao").notNull(),
    nomePct: text("nome_pct").notNull(),
    registro: text("registro").notNull(),
    dataAdmissao: date("data_admissao"),
    dataAlta: date("data_alta"),
    dadosJson: jsonb("dados_json").$type<ProntuarioDadosJson>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("prontuarios_user_created_idx").on(table.userId, table.createdAt),
    index("prontuarios_user_nome_idx").on(table.userId, table.nomePct),
    index("prontuarios_user_registro_idx").on(table.userId, table.registro),
    index("prontuarios_user_template_idx").on(table.userId, table.templateId),
    index("prontuarios_user_datas_idx").on(table.userId, table.dataAdmissao, table.dataAlta),
  ]
);
