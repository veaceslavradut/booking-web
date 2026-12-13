export type ApiError = {
  type: string;
  title: string;
  status: number;
  detail?: string;
};

export * from './auth.js';
