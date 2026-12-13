import {
  customFieldCardParamsSchema,
  customFieldParamsSchema,
  customFieldProjectParamsSchema,
  createCustomFieldRequestSchema,
  setCustomFieldValueRequestSchema,
  updateCustomFieldRequestSchema,
} from "../../lib/contracts/custom-fields.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { CustomFieldRecord } from "./custom-field.repository.js";
import type { CustomFieldEntryRecord, CustomFieldService } from "./custom-field.service.js";
import type { Request, Response } from "express";

export function publicCustomField(field: CustomFieldRecord) {
  return {
    id: field.id,
    projectId: field.projectId,
    name: field.name,
    key: field.key,
    type: field.type,
    options: field.options,
    required: field.required,
    position: field.position,
    createdAt: field.createdAt.toISOString(),
    updatedAt: field.updatedAt.toISOString(),
  };
}

function publicCustomFieldEntry(field: CustomFieldEntryRecord) {
  return {
    ...publicCustomField(field),
    value: field.value,
  };
}

export interface CustomFieldController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  setValue(context: AuthContext, request: Request, response: Response): Promise<void>;
  clearValue(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createCustomFieldController(service: CustomFieldService): CustomFieldController {
  return {
    async list(context, request, response) {
      const { projectId } = customFieldProjectParamsSchema.parse(request.params);
      const customFields = await service.list(context, projectId);

      response.status(200).json({ customFields: customFields.map(publicCustomField) });
    },

    async create(context, request, response) {
      const { projectId } = customFieldProjectParamsSchema.parse(request.params);
      const input = createCustomFieldRequestSchema.parse(request.body);
      const customField = await service.create(context, projectId, input);

      response.status(201).json({ customField: publicCustomField(customField) });
    },

    async update(context, request, response) {
      const { fieldId } = customFieldParamsSchema.parse(request.params);
      const input = updateCustomFieldRequestSchema.parse(request.body);
      const customField = await service.update(context, fieldId, input);

      response.status(200).json({ customField: publicCustomField(customField) });
    },

    async remove(context, request, response) {
      const { fieldId } = customFieldParamsSchema.parse(request.params);

      await service.remove(context, fieldId);

      response.status(204).send();
    },

    async setValue(context, request, response) {
      const { cardId, fieldId } = customFieldCardParamsSchema.parse(request.params);
      const input = setCustomFieldValueRequestSchema.parse(request.body);
      const customField = await service.setValue(context, cardId, fieldId, input.value);

      response.status(200).json({ customField: publicCustomFieldEntry(customField) });
    },

    async clearValue(context, request, response) {
      const { cardId, fieldId } = customFieldCardParamsSchema.parse(request.params);

      await service.clearValue(context, cardId, fieldId);

      response.status(204).send();
    },
  };
}
