export interface ExternalFieldConfig {
  label: string;
  visible: boolean;
  required: boolean;
}

export interface ExternalBankFormConfig {
  formTitle: string;
  formDescription: string;
  submitLabel: string;
  accountTypeOptions: string[];
  fields: {
    bank_name: ExternalFieldConfig;
    account_holder_name: ExternalFieldConfig;
    account_number: ExternalFieldConfig;
    routing_number: ExternalFieldConfig;
    account_type: ExternalFieldConfig;
    description: ExternalFieldConfig;
    description_2: ExternalFieldConfig;
  };
}

export const EXTERNAL_BANK_FORM_CONFIG_KEY = 'external_bank_form_config';

export const DEFAULT_EXTERNAL_BANK_FORM_CONFIG: ExternalBankFormConfig = {
  formTitle: 'Link External Bank Account for Transactions',
  formDescription: '',
  submitLabel: 'Submit Link Request',
  accountTypeOptions: [
    'Checking',
    'Savings',
    'Business Checking',
    'Business Savings',
    'Money Market',
    'Investment',
  ],
  fields: {
    bank_name: { label: 'Bank Name', visible: true, required: true },
    account_holder_name: { label: "Account Holder's Name", visible: true, required: true },
    account_number: { label: 'Account Number', visible: true, required: true },
    routing_number: { label: 'Routing Number', visible: true, required: true },
    account_type: { label: 'Account Type', visible: true, required: true },
    description: { label: 'Description 1', visible: true, required: false },
    description_2: { label: 'Description 2', visible: true, required: false },
  },
};

export function mergeExternalBankFormConfig(raw: any): ExternalBankFormConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_EXTERNAL_BANK_FORM_CONFIG;
  return {
    formTitle: typeof raw.formTitle === 'string' && raw.formTitle.trim() ? raw.formTitle : DEFAULT_EXTERNAL_BANK_FORM_CONFIG.formTitle,
    formDescription: typeof raw.formDescription === 'string' ? raw.formDescription : '',
    submitLabel: typeof raw.submitLabel === 'string' && raw.submitLabel.trim() ? raw.submitLabel : DEFAULT_EXTERNAL_BANK_FORM_CONFIG.submitLabel,
    accountTypeOptions: Array.isArray(raw.accountTypeOptions) && raw.accountTypeOptions.length > 0
      ? raw.accountTypeOptions.filter((o: any) => typeof o === 'string' && o.trim())
      : DEFAULT_EXTERNAL_BANK_FORM_CONFIG.accountTypeOptions,
    fields: {
      bank_name: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.bank_name, ...(raw.fields?.bank_name || {}) },
      account_holder_name: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.account_holder_name, ...(raw.fields?.account_holder_name || {}) },
      account_number: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.account_number, ...(raw.fields?.account_number || {}) },
      routing_number: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.routing_number, ...(raw.fields?.routing_number || {}) },
      account_type: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.account_type, ...(raw.fields?.account_type || {}) },
      description: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.description, ...(raw.fields?.description || {}) },
      description_2: { ...DEFAULT_EXTERNAL_BANK_FORM_CONFIG.fields.description_2, ...(raw.fields?.description_2 || {}) },
    },
  };
}
