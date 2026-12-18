// @flow

import { TreeQueryInput } from '@box/combobox-with-api';
import Cache from '../../utils/Cache';
import * as ErrorUtil from '../../utils/error';
import Metadata from '../Metadata';
import {
    ERROR_CODE_CREATE_METADATA,
    ERROR_CODE_DELETE_METADATA,
    ERROR_CODE_FETCH_METADATA_SUGGESTIONS,
    ERROR_CODE_FETCH_METADATA_TEMPLATES,
    ERROR_CODE_FETCH_METADATA,
    ERROR_CODE_FETCH_SKILLS,
    ERROR_CODE_UPDATE_METADATA,
    ERROR_CODE_UPDATE_SKILLS,
    METADATA_NAMESPACE_GLOBAL,
    METADATA_SCOPE_GLOBAL,
    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
    METADATA_TEMPLATE_CLASSIFICATION,
    METADATA_TEMPLATE_PROPERTIES,
    TYPE_FILE,
    ERROR_CODE_EMPTY_METADATA_SUGGESTIONS,
    ERROR_CODE_FETCH_METADATA_OPTIONS,
    ERROR_CODE_FETCH_METADATA_TAXONOMY,
    ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE,
} from '../../constants';
import { handleOnAbort } from '../utils';

let metadata: Metadata;

jest.mock('../utils', () => ({
    ...jest.requireActual('../utils'),
    handleOnAbort: jest.fn(),
}));

describe('api/Metadata', () => {
    beforeEach(() => {
        metadata = new Metadata({});
        jest.resetAllMocks();
    });

    describe('getCacheKey()', () => {
        test('should return correct key', () => {
            expect(metadata.getCacheKey('foo')).toBe('file_foo');
        });
    });

    describe('getMetadataCacheKey()', () => {
        test('should return correct key', () => {
            expect(metadata.getMetadataCacheKey('foo')).toBe('metadata_foo');
        });
    });

    describe('getSkillsCacheKey()', () => {
        test('should return correct key', () => {
            expect(metadata.getSkillsCacheKey('foo')).toBe('metadata_foo_skills');
        });
    });

    describe('getClassificationCacheKey()', () => {
        test('should return correct key', () => {
            expect(metadata.getClassificationCacheKey('foo')).toBe('metadata_foo_classification');
        });
    });

    describe('getMetadataUrl()', () => {
        test('should return base api url when no template or scope', () => {
            expect(metadata.getMetadataUrl('foo')).toBe('https://api.box.com/2.0/files/foo/metadata');
            expect(metadata.getMetadataUrl('foo', '', 'template')).toBe('https://api.box.com/2.0/files/foo/metadata');
            expect(metadata.getMetadataUrl('foo', 'scope')).toBe('https://api.box.com/2.0/files/foo/metadata');
        });
        test('should return correct api url with scope and template', () => {
            expect(metadata.getMetadataUrl('foo', 'scope', 'template')).toBe(
                'https://api.box.com/2.0/files/foo/metadata/scope/template',
            );
        });
        test('should route through metadataApiHost when distinct from apiHost', () => {
            const regional = new Metadata({ metadataApiHost: 'https://api-jp.box.com' });
            expect(regional.getMetadataUrl('foo')).toBe('https://api-jp.box.com/2.0/files/foo/metadata');
            expect(regional.getMetadataUrl('foo', 'enterprise_123', 'template')).toBe(
                'https://api-jp.box.com/2.0/files/foo/metadata/enterprise_123/template',
            );
        });
        test('should fall back to apiHost when metadataApiHost is empty', () => {
            const empty = new Metadata({ metadataApiHost: '' });
            expect(empty.getMetadataUrl('foo')).toBe('https://api.box.com/2.0/files/foo/metadata');
        });
        test('should fall back to apiHost when metadataApiHost equals apiHost', () => {
            const equal = new Metadata({
                apiHost: 'https://api.box.com',
                metadataApiHost: 'https://api.box.com',
            });
            expect(equal.getMetadataUrl('foo')).toBe('https://api.box.com/2.0/files/foo/metadata');
        });
        test('should normalize a trailing slash on metadataApiHost', () => {
            const trailing = new Metadata({ metadataApiHost: 'https://api-jp.box.com/' });
            expect(trailing.getMetadataUrl('foo')).toBe('https://api-jp.box.com/2.0/files/foo/metadata');
        });
    });

    describe('getMetadataUrlForFolder()', () => {
        test('should return base api url for folder when no template or scope', () => {
            expect(metadata.getMetadataUrlForFolder('123')).toBe('https://api.box.com/2.0/folders/123/metadata');
        });
        test('should return correct api url for folder with scope and template', () => {
            expect(metadata.getMetadataUrlForFolder('123', 'scope', 'template')).toBe(
                'https://api.box.com/2.0/folders/123/metadata/scope/template',
            );
        });
        test('should route through metadataApiHost when distinct from apiHost', () => {
            const regional = new Metadata({ metadataApiHost: 'https://api-jp.box.com' });
            expect(regional.getMetadataUrlForFolder('123', 'scope', 'template')).toBe(
                'https://api-jp.box.com/2.0/folders/123/metadata/scope/template',
            );
        });
    });

    describe('getMetadataTemplateUrl()', () => {
        test('should return correct base api url', () => {
            expect(metadata.getMetadataTemplateUrl('scope')).toBe('https://api.box.com/2.0/metadata_templates');
        });
        test('should route through metadataApiHost when distinct from apiHost', () => {
            const regional = new Metadata({ metadataApiHost: 'https://api-jp.box.com' });
            expect(regional.getMetadataTemplateUrl()).toBe('https://api-jp.box.com/2.0/metadata_templates');
        });
        test('should fall back to apiHost when metadataApiHost equals apiHost', () => {
            const equal = new Metadata({ apiHost: 'https://api.box.com', metadataApiHost: 'https://api.box.com' });
            expect(equal.getMetadataTemplateUrl()).toBe('https://api.box.com/2.0/metadata_templates');
        });
        test('should normalize a trailing slash on metadataApiHost', () => {
            const trailing = new Metadata({ metadataApiHost: 'https://api-jp.box.com/' });
            expect(trailing.getMetadataTemplateUrl()).toBe('https://api-jp.box.com/2.0/metadata_templates');
        });
    });

    describe('getMetadataTemplateUrlForInstance()', () => {
        test('should return template url for an instance', () => {
            expect(metadata.getMetadataTemplateUrlForInstance('id')).toBe(
                'https://api.box.com/2.0/metadata_templates?metadata_instance_id=id',
            );
        });
    });

    describe('getMetadataTemplateSchemaUrl()', () => {
        test('should return url for to get metadata schema using template key', () => {
            const templateKey = 'templateKey_123';
            expect(metadata.getMetadataTemplateSchemaUrl(templateKey)).toBe(
                `https://api.box.com/2.0/metadata_templates/enterprise/${templateKey}/schema`,
            );
        });
    });

    describe('getMetadataTemplateUrlForScope()', () => {
        test('should return correct template url for scope', () => {
            expect(metadata.getMetadataTemplateUrlForScope('scope')).toBe(
                'https://api.box.com/2.0/metadata_templates/scope',
            );
        });

        test('should rewrite global to box.metadata in FINAL mode', () => {
            metadata.metadataNamespaceMode = 'FINAL';
            expect(metadata.getMetadataTemplateUrlForScope('global')).toBe(
                `https://api.box.com/2.0/metadata_templates/${METADATA_NAMESPACE_GLOBAL}`,
            );
        });
    });

    describe('getCustomPropertiesTemplate()', () => {
        test('should return correct properties template', () => {
            expect(metadata.getCustomPropertiesTemplate()).toEqual({
                id: expect.stringContaining('metadata_template_'),
                scope: METADATA_SCOPE_GLOBAL,
                namespace: METADATA_NAMESPACE_GLOBAL,
                templateKey: METADATA_TEMPLATE_PROPERTIES,
                hidden: false,
                fields: [],
            });
        });
    });

    describe('createEditor()', () => {
        test('should return an uneditable editor', () => {
            expect(
                metadata.createEditor(
                    {
                        $id: 'id',
                        $foo: 'bar',
                        foo: 'bar',
                        $canEdit: true,
                    },
                    { id: 'foo' },
                    false,
                ),
            ).toEqual({
                template: {
                    id: 'foo',
                },
                instance: {
                    id: 'id',
                    canEdit: false,
                    data: {
                        foo: 'bar',
                    },
                },
            });
        });

        test('should return an editable editor', () => {
            expect(
                metadata.createEditor(
                    {
                        $id: 'id',
                        $foo: 'bar',
                        foo: 'bar',
                        $canEdit: true,
                    },
                    { id: 'foo' },
                    true,
                ),
            ).toEqual({
                template: {
                    id: 'foo',
                },
                instance: {
                    id: 'id',
                    canEdit: true,
                    data: {
                        foo: 'bar',
                    },
                },
            });
        });
    });

    describe('createTemplateInstance()', () => {
        test('should return Metadata Template Instance', () => {
            expect(
                metadata.createTemplateInstance(
                    {
                        $id: '321',
                        $template: '',
                        $canEdit: true,
                        testStringField: 'This is string',
                        testFloatField: '2.1',
                    },
                    {
                        displayName: 'Test template',
                        fields: [
                            {
                                description: 'Test description',
                                displayName: 'Test string field',
                                id: '123',
                                key: 'testStringField',
                                type: 'string',
                            },
                            {
                                description: 'Test description',
                                displayName: 'Test float field',
                                id: '456',
                                key: 'testFloatField',
                                type: 'float',
                            },
                        ],
                        id: '123456',
                        templateKey: 'instance_from_template',
                        scope: 'enterprise',
                    },
                    true,
                ),
            ).toEqual({
                canEdit: true,
                displayName: 'Test template',
                hidden: undefined,
                id: '123456',
                isExternallyOwned: false,
                fields: [
                    {
                        description: 'Test description',
                        displayName: 'Test string field',
                        id: '123',
                        key: 'testStringField',
                        type: 'string',
                        value: 'This is string',
                    },
                    {
                        description: 'Test description',
                        displayName: 'Test float field',
                        id: '456',
                        key: 'testFloatField',
                        type: 'float',
                        value: '2.1',
                    },
                ],
                scope: 'enterprise',
                templateKey: 'instance_from_template',
                type: undefined,
            });
        });

        test('should return Metadata Template Instance for Custom Metadata', () => {
            expect(
                metadata.createTemplateInstance(
                    {
                        $canEdit: true,
                        $id: '321',
                        $template: '',
                        testCustomField: 'This is string',
                    },
                    {
                        displayName: 'Test template',
                        fields: [],
                        id: '123456',
                        templateKey: 'properties',
                    },
                    false,
                ),
            ).toEqual({
                canEdit: false,
                displayName: 'Test template',
                hidden: undefined,
                id: '123456',
                isExternallyOwned: false,
                fields: [
                    {
                        key: 'testCustomField',
                        type: 'string',
                        value: 'This is string',
                    },
                ],
                scope: undefined,
                templateKey: 'properties',
                type: undefined,
            });
        });

        test('should extract confidenceScore and targetLocation when isConfidenceScoreEnabled is true', () => {
            const targetLocationString =
                '[{"itemId":"123","page":1,"text":"Test","boundingBox":{"left":0.1,"top":0.2,"right":0.3,"bottom":0.4}}]';
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        confidenceScore: 0.95,
                        confidenceLevel: 'high',
                        process: 'AI_ACCEPTED',
                        targetLocation: targetLocationString,
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    {
                        description: 'Test description',
                        displayName: 'Test string field',
                        id: '123',
                        key: 'testStringField',
                        type: 'string',
                    },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, true);

            expect(result.fields[0].value).toBe('California');
            expect(result.fields[0].confidenceScore).toEqual({ value: 0.95, level: 'high', isAccepted: true });
            expect(result.fields[0].targetLocation).toEqual([
                { itemId: '123', page: 1, text: 'Test', boundingBox: { left: 0.1, top: 0.2, right: 0.3, bottom: 0.4 } },
            ]);
        });

        test('should not set confidenceScore or targetLocation when isConfidenceScoreEnabled is false', () => {
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        confidenceScore: 0.95,
                        confidenceLevel: 'high',
                        process: 'AI_ACCEPTED',
                        targetLocation:
                            '[{"itemId":"1","page":1,"text":"T","boundingBox":{"left":0,"top":0,"right":1,"bottom":1}}]',
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    { description: 'Test', displayName: 'Test field', id: '1', key: 'testStringField', type: 'string' },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, false);

            expect(result.fields[0].value).toBe('California');
            expect(result.fields[0].confidenceScore).toBeUndefined();
            expect(result.fields[0].targetLocation).toBeUndefined();
        });

        test('should not set confidenceScore when details are incomplete', () => {
            const targetLocationString =
                '[{"itemId":"1","page":1,"text":"T","boundingBox":{"left":0,"top":0,"right":1,"bottom":1}}]';
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        // no confidenceScore or confidenceLevel
                        targetLocation: targetLocationString,
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    { description: 'Test', displayName: 'Test field', id: '1', key: 'testStringField', type: 'string' },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, true);

            expect(result.fields[0].value).toBe('California');
            expect(result.fields[0].confidenceScore).toBeUndefined();
            expect(result.fields[0].targetLocation).toEqual([
                { itemId: '1', page: 1, text: 'T', boundingBox: { left: 0, top: 0, right: 1, bottom: 1 } },
            ]);
        });

        test('should set isExtracted when process is AI_EXTRACTED and isBoundingBoxOrConfidenceScoreReviewEnabled is true', () => {
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        process: 'AI_EXTRACTED',
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    { description: 'Test', displayName: 'Test field', id: '1', key: 'testStringField', type: 'string' },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, true);

            expect(result.fields[0].value).toBe('California');
            expect(result.fields[0].isExtracted).toBe(true);
        });

        test('should not set isExtracted when process is not AI_EXTRACTED', () => {
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        process: 'AI_ACCEPTED',
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    { description: 'Test', displayName: 'Test field', id: '1', key: 'testStringField', type: 'string' },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, true);

            expect(result.fields[0].isExtracted).toBeUndefined();
        });

        test('should not set isExtracted when isBoundingBoxOrConfidenceScoreReviewEnabled is false', () => {
            const instance = {
                $id: '321',
                $template: '',
                $canEdit: true,
                testStringField: {
                    values: 'California',
                    details: {
                        process: 'AI_EXTRACTED',
                    },
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [
                    { description: 'Test', displayName: 'Test field', id: '1', key: 'testStringField', type: 'string' },
                ],
                id: '123456',
                templateKey: 'instance_from_template',
                scope: 'enterprise',
            };

            const result = metadata.createTemplateInstance(instance, template, true, false, false);

            expect(result.fields[0].isExtracted).toBeUndefined();
        });

        test('should extract values from detailed field in custom metadata (properties template)', () => {
            const instance = {
                $canEdit: true,
                $id: '321',
                $template: '',
                testCustomField: {
                    values: 'DetailedStringValue',
                    details: {},
                },
            };
            const template = {
                displayName: 'Test template',
                fields: [],
                id: '123456',
                templateKey: 'properties',
            };

            const result = metadata.createTemplateInstance(instance, template, false);

            expect(result.fields[0].value).toBe('DetailedStringValue');
        });

        test('should rewrite a legacy global scope to box.metadata in FINAL mode', () => {
            metadata.metadataNamespaceMode = 'FINAL';

            const result = metadata.createTemplateInstance(
                { $id: '321', $template: 'properties', $canEdit: true },
                {
                    displayName: 'Custom Metadata',
                    fields: [],
                    id: '123456',
                    templateKey: 'properties',
                    scope: 'global',
                },
                true,
            );

            expect(result.scope).toBe(METADATA_NAMESPACE_GLOBAL);
        });
    });

    describe('getTaxonomyLevelsForTemplates()', () => {
        test('should return array of template instances with taxonomy levels data - old API with camelCase', async () => {
            const metadataTemplates = [
                {
                    id: 1,
                    hidden: false,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }, { type: 'string' }],
                },
                { id: 2, hidden: false, fields: [{ type: 'string', namespace: 'namespace2' }] },
            ];
            const fileId = 'id';

            metadata.getTaxonomyLevelsForTemplatesUrl = jest.fn().mockReturnValue('template_url');
            metadata.xhr.get = jest.fn().mockResolvedValue({
                data: {
                    levels: [
                        { displayName: 'level 1', description: 'This is level' },
                        { displayName: 'level 2', description: 'Another level' },
                    ],
                },
            });

            const result = await metadata.getTaxonomyLevelsForTemplates(metadataTemplates, fileId);

            const expected = [
                {
                    id: 1,
                    hidden: false,
                    fields: [
                        {
                            type: 'taxonomy',
                            namespace: 'namespace1',
                            taxonomyKey: '123',
                            levels: [
                                { displayName: 'level 1', description: 'This is level' },
                                { displayName: 'level 2', description: 'Another level' },
                            ],
                        },
                        { type: 'string' },
                    ],
                },
                { id: 2, hidden: false, fields: [{ type: 'string', namespace: 'namespace2' }] },
            ];

            expect(metadata.getTaxonomyLevelsForTemplatesUrl).toHaveBeenCalledTimes(1);
            expect(metadata.getTaxonomyLevelsForTemplatesUrl).toHaveBeenCalledWith(
                'metadata_taxonomies/namespace1/123',
            );
            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
            });
            expect(result).toEqual(expected);
        });
        test('should return array of template instances with taxonomy levels data - new API with snake_case', async () => {
            const metadataTemplates = [
                {
                    id: 1,
                    hidden: false,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomy_key: '123' }, { type: 'string' }],
                },
                { id: 2, hidden: false, fields: [{ type: 'string', namespace: 'namespace2' }] },
            ];
            const fileId = 'id';

            metadata.getTaxonomyLevelsForTemplatesUrl = jest.fn().mockReturnValue('template_url');
            metadata.xhr.get = jest.fn().mockResolvedValue({
                data: {
                    levels: [
                        { display_name: 'level 1', description: 'This is level' },
                        { display_name: 'level 2', description: 'Another level' },
                    ],
                },
            });

            const result = await metadata.getTaxonomyLevelsForTemplates(metadataTemplates, fileId);

            const expected = [
                {
                    id: 1,
                    hidden: false,
                    fields: [
                        {
                            type: 'taxonomy',
                            namespace: 'namespace1',
                            taxonomyKey: '123',
                            levels: [
                                { displayName: 'level 1', description: 'This is level' },
                                { displayName: 'level 2', description: 'Another level' },
                            ],
                        },
                        { type: 'string' },
                    ],
                },
                { id: 2, hidden: false, fields: [{ type: 'string', namespace: 'namespace2' }] },
            ];

            expect(metadata.getTaxonomyLevelsForTemplatesUrl).toHaveBeenCalledTimes(1);
            expect(metadata.getTaxonomyLevelsForTemplatesUrl).toHaveBeenCalledWith(
                'metadata_taxonomies/namespace1/123',
            );
            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
            });
            expect(result).toEqual(expected);
        });

        test('should keep templates when a taxonomy fetch fails', async () => {
            const metadataTemplates = [
                {
                    id: 1,
                    hidden: false,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: 'missing' }, { type: 'string' }],
                },
            ];
            metadata.getTaxonomyLevelsForTemplatesUrl = jest.fn().mockReturnValue('template_url');
            metadata.xhr.get = jest.fn().mockRejectedValue({ status: 404 });

            const result = await metadata.getTaxonomyLevelsForTemplates(metadataTemplates, 'id');

            expect(result).toEqual([
                {
                    id: 1,
                    hidden: false,
                    fields: [
                        {
                            type: 'taxonomy',
                            namespace: 'namespace1',
                            taxonomyKey: 'missing',
                            levels: [],
                        },
                        { type: 'string' },
                    ],
                },
            ]);
        });

        test('should fetch a shared taxonomy once for concurrent template batches', async () => {
            let resolveGet;
            metadata.xhr.get = jest.fn().mockImplementation(
                () =>
                    new Promise(resolve => {
                        resolveGet = resolve;
                    }),
            );
            const templatesForFirstInstance = [
                {
                    id: 1,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                },
            ];
            const templatesForSecondInstance = [
                {
                    id: 2,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                },
            ];

            const pending = Promise.all([
                metadata.getTaxonomyLevelsForTemplates(templatesForFirstInstance, 'id'),
                metadata.getTaxonomyLevelsForTemplates(templatesForSecondInstance, 'id'),
            ]);

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);

            resolveGet({
                data: {
                    levels: [{ displayName: 'level 1', description: 'This is level' }],
                },
            });

            const [first, second] = await pending;
            const expectedLevels = [{ displayName: 'level 1', description: 'This is level' }];

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(first[0].fields[0].levels).toEqual(expectedLevels);
            expect(second[0].fields[0].levels).toEqual(expectedLevels);
        });

        test('should reuse taxonomy levels already loaded for another instance', async () => {
            metadata.xhr.get = jest.fn().mockResolvedValue({
                data: {
                    levels: [{ displayName: 'level 1', description: 'This is level' }],
                },
            });

            await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        id: 1,
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );
            const second = await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        id: 2,
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(second[0].fields[0].levels).toEqual([{ displayName: 'level 1', description: 'This is level' }]);
        });

        test('should request each distinct taxonomy once', async () => {
            metadata.xhr.get = jest.fn().mockResolvedValue({
                data: {
                    levels: [{ displayName: 'level 1' }],
                },
            });

            await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        id: 1,
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: 'continents' }],
                    },
                    {
                        id: 2,
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: 'colors' }],
                    },
                ],
                'id',
            );

            expect(metadata.xhr.get).toHaveBeenCalledTimes(2);
        });

        test('should retry a taxonomy fetch after a failure', async () => {
            metadata.xhr.get = jest
                .fn()
                .mockRejectedValueOnce({ status: 404 })
                .mockResolvedValueOnce({
                    data: {
                        levels: [{ displayName: 'level 1', description: 'This is level' }],
                    },
                });
            const templates = [
                {
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                },
            ];

            const first = await metadata.getTaxonomyLevelsForTemplates(templates, 'id');
            const second = await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );

            expect(first[0].fields[0].levels).toEqual([]);
            expect(second[0].fields[0].levels).toEqual([{ displayName: 'level 1', description: 'This is level' }]);
            expect(metadata.xhr.get).toHaveBeenCalledTimes(2);
        });

        test('should retry a taxonomy fetch when the response omits levels', async () => {
            metadata.xhr.get = jest
                .fn()
                .mockResolvedValueOnce({ data: {} })
                .mockResolvedValueOnce({
                    data: {
                        levels: [{ displayName: 'level 1', description: 'This is level' }],
                    },
                });
            const templates = [
                {
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                },
            ];

            const first = await metadata.getTaxonomyLevelsForTemplates(templates, 'id');
            const second = await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );

            expect(first[0].fields[0].levels).toEqual([]);
            expect(second[0].fields[0].levels).toEqual([{ displayName: 'level 1', description: 'This is level' }]);
            expect(metadata.xhr.get).toHaveBeenCalledTimes(2);
            await expect(metadata.taxonomyLevelsRequests['id:metadata_taxonomies/namespace1/123']).resolves.toEqual([
                { displayName: 'level 1', description: 'This is level' },
            ]);
        });

        test('should reuse a confirmed empty taxonomy level list', async () => {
            metadata.xhr.get = jest.fn().mockResolvedValue({
                data: {
                    levels: [],
                },
            });

            await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );
            const second = await metadata.getTaxonomyLevelsForTemplates(
                [
                    {
                        fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: '123' }],
                    },
                ],
                'id',
            );

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(second[0].fields[0].levels).toEqual([]);
        });

        test('should reject when taxonomy levels fail and throwOnError is set', async () => {
            const metadataTemplates = [
                {
                    id: 1,
                    hidden: false,
                    fields: [{ type: 'taxonomy', namespace: 'namespace1', taxonomyKey: 'missing' }],
                },
            ];
            const error = { status: 500 };
            metadata.getTaxonomyLevelsForTemplatesUrl = jest.fn().mockReturnValue('template_url');
            metadata.xhr.get = jest.fn().mockRejectedValue(error);

            await expect(
                metadata.getTaxonomyLevelsForTemplates(metadataTemplates, 'id', { throwOnError: true }),
            ).rejects.toEqual(error);
        });
    });

    describe('getTemplates()', () => {
        test('should return templates with enterprise scope', async () => {
            const templatesFromServer = [
                { id: 1, hidden: false },
                { id: 2, hidden: true },
                { id: 3, hidden: false },
                { id: 4, hidden: false },
                {
                    id: 5,
                    hidden: true,
                    templateKey: METADATA_TEMPLATE_CLASSIFICATION,
                },
                {
                    id: 6,
                    hidden: false,
                    templateKey: METADATA_TEMPLATE_CLASSIFICATION,
                },
            ];
            metadata.getMetadataTemplateUrlForScope = jest.fn().mockReturnValueOnce('template_url');
            metadata.getTaxonomyLevelsForTemplates = jest.fn().mockReturnValueOnce(templatesFromServer);
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: templatesFromServer,
                },
            });
            const templates = await metadata.getTemplates('id', 'enterprise');
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TEMPLATES);
            expect(templates).toEqual(templates);
            expect(metadata.getMetadataTemplateUrlForScope).toHaveBeenCalledWith('enterprise');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
                params: {
                    limit: 1000,
                },
            });
            expect(metadata.getTaxonomyLevelsForTemplates).toHaveBeenCalledWith(templatesFromServer, 'id');
        });

        test('should return templates scoped to instance id', async () => {
            const templatesFromServer = [{ id: 1, hidden: false }];
            metadata.getMetadataTemplateUrlForInstance = jest.fn().mockReturnValueOnce('template_url');
            metadata.getTaxonomyLevelsForTemplates = jest.fn().mockReturnValueOnce(templatesFromServer);
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: templatesFromServer,
                },
            });
            const expected = [{ hidden: false, id: 1 }];
            const templates = await metadata.getTemplates('id', 'scope', 'id');
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TEMPLATES);
            expect(templates).toEqual(expected);
            expect(metadata.getMetadataTemplateUrlForInstance).toHaveBeenCalledWith('id');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
                params: {
                    limit: 1000,
                },
            });
            expect(metadata.getTaxonomyLevelsForTemplates).toHaveBeenCalledWith(templatesFromServer, 'id');
        });
        test('should return empty array of templates when error is 400', async () => {
            const error = new Error();
            error.status = 400;
            metadata.getMetadataTemplateUrlForScope = jest.fn().mockReturnValueOnce('template_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let templates;
            try {
                templates = await metadata.getTemplates('id', 'scope');
            } catch (e) {
                expect(e.status).toEqual(400);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TEMPLATES);
            expect(templates).toEqual([]);
            expect(metadata.getMetadataTemplateUrlForScope).toHaveBeenCalledWith('scope');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
                params: {
                    limit: 1000,
                },
            });
        });
        test('should throw error when error is not 400', async () => {
            const error = new Error();
            error.status = 401;
            metadata.getMetadataTemplateUrlForScope = jest.fn().mockReturnValueOnce('template_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let templates;
            try {
                templates = await metadata.getTemplates('id', 'scope');
            } catch (e) {
                expect(e.status).toEqual(401);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TEMPLATES);
            expect(templates).toBeUndefined();
            expect(metadata.getMetadataTemplateUrlForScope).toHaveBeenCalledWith('scope');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'template_url',
                id: 'file_id',
                params: {
                    limit: 1000,
                },
            });
        });
    });

    describe('getEnterpriseNamespaceFromInstances()', () => {
        test('should prefer $scope when it is an enterprise scope', () => {
            expect(
                metadata.getEnterpriseNamespaceFromInstances([
                    { $scope: 'enterprise_999', $namespace: 'enterprise_123.legal' },
                ]),
            ).toBe('enterprise_999');
        });

        test('should extract enterprise root namespace from dot-delimited namespace', () => {
            expect(metadata.getEnterpriseNamespaceFromInstances([{ $namespace: 'enterprise_123456.legal' }])).toBe(
                'enterprise_123456',
            );
        });

        test('should return null when no enterprise scope or namespace is present', () => {
            expect(metadata.getEnterpriseNamespaceFromInstances([{ $scope: 'global' }])).toBeNull();
            expect(metadata.getEnterpriseNamespaceFromInstances([])).toBeNull();
        });
    });

    describe('getTemplateSchemaForEditor()', () => {
        const file = { id: '123' };
        const namespaceFqn = 'enterprise_1.legal';
        const templateKey = 'testNestedWithTaxonomy';

        test('should attach taxonomy levels for a child-namespace schema', async () => {
            metadata.xhr.get = jest
                .fn()
                .mockResolvedValueOnce({
                    data: {
                        namespace: namespaceFqn,
                        templateKey,
                        displayName: 'Nested',
                        hidden: false,
                        fields: [
                            {
                                type: 'taxonomy',
                                key: 'abcd',
                                displayName: 'ABCD',
                                hidden: false,
                                namespace: 'enterprise_1',
                                taxonomyKey: 'continents',
                            },
                        ],
                    },
                })
                .mockResolvedValueOnce({
                    data: {
                        levels: [
                            { displayName: 'Country', description: 'First level', level: 1 },
                            { displayName: 'Region', description: 'Second level', level: 2 },
                        ],
                    },
                });

            const schema = await metadata.getTemplateSchemaForEditor(namespaceFqn, templateKey, file);

            expect(metadata.xhr.get).toHaveBeenNthCalledWith(1, {
                url: `https://api.box.com/2.0/metadata_templates/${namespaceFqn}/${templateKey}/schema`,
                id: 'file_123',
            });
            expect(metadata.xhr.get).toHaveBeenNthCalledWith(2, {
                url: 'https://api.box.com/2.0/metadata_taxonomies/enterprise_1/continents',
                id: 'file_123',
            });
            expect(schema).toEqual({
                namespace: namespaceFqn,
                templateKey,
                displayName: 'Nested',
                hidden: false,
                fields: [
                    {
                        type: 'taxonomy',
                        key: 'abcd',
                        displayName: 'ABCD',
                        hidden: false,
                        namespace: 'enterprise_1',
                        taxonomyKey: 'continents',
                        levels: [
                            { displayName: 'Country', description: 'First level', level: 1 },
                            { displayName: 'Region', description: 'Second level', level: 2 },
                        ],
                    },
                ],
            });
        });

        test('should not request taxonomy levels when the schema has no taxonomy fields', async () => {
            metadata.xhr.get = jest.fn().mockResolvedValueOnce({
                data: {
                    namespace: namespaceFqn,
                    templateKey,
                    displayName: 'Nested',
                    hidden: false,
                    fields: [{ type: 'string', key: 'vendor', displayName: 'Vendor', hidden: false }],
                },
            });

            const schema = await metadata.getTemplateSchemaForEditor(namespaceFqn, templateKey, file);

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(schema.fields).toEqual([{ type: 'string', key: 'vendor', displayName: 'Vendor', hidden: false }]);
        });

        test('should return the schema without taxonomy levels when the file id is missing', async () => {
            metadata.xhr.get = jest.fn().mockResolvedValueOnce({
                data: {
                    namespace: namespaceFqn,
                    templateKey,
                    displayName: 'Nested',
                    hidden: false,
                    fields: [
                        {
                            type: 'taxonomy',
                            key: 'abcd',
                            displayName: 'ABCD',
                            hidden: false,
                            namespace: 'enterprise_1',
                            taxonomyKey: 'continents',
                        },
                    ],
                },
            });

            const schema = await metadata.getTemplateSchemaForEditor(namespaceFqn, templateKey, {});

            expect(metadata.xhr.get).toHaveBeenCalledTimes(1);
            expect(schema.fields[0].levels).toBeUndefined();
        });

        test('should reject when taxonomy levels cannot be loaded', async () => {
            const error = { status: 500 };
            metadata.xhr.get = jest
                .fn()
                .mockResolvedValueOnce({
                    data: {
                        namespace: namespaceFqn,
                        templateKey,
                        displayName: 'Nested',
                        hidden: false,
                        fields: [
                            {
                                type: 'taxonomy',
                                key: 'abcd',
                                displayName: 'ABCD',
                                hidden: false,
                                namespace: 'enterprise_1',
                                taxonomyKey: 'continents',
                            },
                        ],
                    },
                })
                .mockRejectedValueOnce(error);

            await expect(metadata.getTemplateSchemaForEditor(namespaceFqn, templateKey, file)).rejects.toEqual(error);
        });
    });

    describe('getSchemaByTemplateKey()', () => {
        test('should return metadata template for provided template key', async () => {
            const metadataTemplate = 'metadataTemplate';
            const templateKey = 'templateKey_123';
            const url = `https://api.box.com/2.0/metadata_templates/enterprise/${templateKey}/schema`;
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.resolve(metadataTemplate));

            const response = await metadata.getSchemaByTemplateKey(templateKey);

            expect(metadata.xhr.get).toHaveBeenCalledWith({ url });
            expect(response).toBe(metadataTemplate);
        });

        test('should use distinct cache keys when scope differs', async () => {
            const templateKey = 'templateKey_123';
            const enterpriseResponse = { data: { scope: 'enterprise' } };
            const namespaceResponse = { data: { namespace: 'enterprise_123' } };
            metadata.xhr.get = jest
                .fn()
                .mockResolvedValueOnce(enterpriseResponse)
                .mockResolvedValueOnce(namespaceResponse);

            const first = await metadata.getSchemaByTemplateKey(templateKey, 'enterprise');
            const second = await metadata.getSchemaByTemplateKey(templateKey, 'enterprise_123');
            const firstCached = await metadata.getSchemaByTemplateKey(templateKey, 'enterprise');

            expect(first).toBe(enterpriseResponse);
            expect(second).toBe(namespaceResponse);
            expect(firstCached).toBe(enterpriseResponse);
            expect(metadata.xhr.get).toHaveBeenCalledTimes(2);
        });
    });

    describe('getInstances()', () => {
        test('should return templates with enterprise scope', async () => {
            const instancesFromServer = [
                { id: 1, hidden: false },
                { id: 2, hidden: true },
                { id: 3, hidden: false },
                { id: 4, hidden: false },
            ];
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: instancesFromServer,
                },
            });
            const instances = await metadata.getInstances('id');
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA);
            expect(instances).toEqual(instances);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith('id');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });
        test('should return empty array of templates when error is 400', async () => {
            const error = new Error();
            error.status = 400;
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let instances;
            try {
                instances = await metadata.getInstances('id');
            } catch (e) {
                expect(e.status).toEqual(400);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA);
            expect(instances).toEqual([]);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith('id');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });
        test('should throw error when error is not 400', async () => {
            const error = new Error();
            error.status = 401;
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let instances;
            try {
                instances = await metadata.getInstances('id');
            } catch (e) {
                expect(e.status).toEqual(401);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA);
            expect(instances).toBeUndefined();
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith('id');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });
        test('should apply hydrated query string param for isMetadataRedesign', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: [],
                },
            });
            await metadata.getInstances('id', true);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url?view=hydrated',
                id: 'file_id',
            });
        });

        test('should make both detailed and hydrated calls when isMetadataRedesign and isConfidenceScoreEnabled are true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest
                .fn()
                .mockResolvedValueOnce({
                    data: {
                        entries: [
                            {
                                $id: 'inst-1',
                                region: {
                                    values: ['uuid-1'],
                                    details: { updatedAt: 1000, updatedBy: 'user1', updatedAppId: 'app1' },
                                },
                            },
                        ],
                    },
                })
                .mockResolvedValueOnce({
                    data: {
                        entries: [
                            {
                                $id: 'inst-1',
                                region: [{ id: 'uuid-1', displayName: 'Japan', level: '1', nodePath: [] }],
                            },
                        ],
                    },
                });
            const result = await metadata.getInstances('id', true, true);
            expect(metadata.xhr.get).toHaveBeenCalledTimes(2);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url?view=detailed',
                id: 'file_id',
            });
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url?view=hydrated',
                id: 'file_id',
            });
            expect(result).toEqual([
                {
                    $id: 'inst-1',
                    region: {
                        values: [{ id: 'uuid-1', displayName: 'Japan', level: '1', nodePath: [] }],
                        details: { updatedAt: 1000, updatedBy: 'user1', updatedAppId: 'app1' },
                    },
                },
            ]);
        });

        test('should not apply view query string param when isMetadataRedesign is false even if isConfidenceScoreEnabled is true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: [],
                },
            });
            await metadata.getInstances('id', false, true);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });

        test('should make both detailed and hydrated calls when isMetadataRedesign and shouldFetchDetailedMetadata are true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.getDetailedInstancesWithHydratedTaxonomy = jest.fn().mockResolvedValueOnce([]);
            await metadata.getInstances('id', true, false, true);
            expect(metadata.getDetailedInstancesWithHydratedTaxonomy).toHaveBeenCalledWith('metadata_url', 'file_id');
        });

        test('should not fetch detailed view when isMetadataRedesign is false even if shouldFetchDetailedMetadata is true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: [],
                },
            });
            await metadata.getInstances('id', false, false, true);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });

        test('should fetch detailed view when isMetadataRedesign, isBoundingBoxOrConfidenceScoreReviewEnabled and shouldFetchDetailedMetadata are all true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.getDetailedInstancesWithHydratedTaxonomy = jest.fn().mockResolvedValueOnce([]);
            await metadata.getInstances('id', true, true, true);
            expect(metadata.getDetailedInstancesWithHydratedTaxonomy).toHaveBeenCalledWith('metadata_url', 'file_id');
        });

        test('should not fetch detailed view when isMetadataRedesign is false even if isBoundingBoxOrConfidenceScoreReviewEnabled and shouldFetchDetailedMetadata are true', async () => {
            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('metadata_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    entries: [],
                },
            });
            await metadata.getInstances('id', false, true, true);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'metadata_url',
                id: 'file_id',
            });
        });
    });

    describe('getUserAddableTemplates()', () => {
        test('should return empty array when metadata feature is off', async () => {
            const custom = 'custom';
            const ent = [{ templateKey: 'e1' }, { templateKey: 'e2' }];
            const templates = [...ent, { templateKey: 'securityClassification-6VMVochwUWo' }];
            expect(metadata.getUserAddableTemplates(custom, templates, false)).toEqual([]);
        });
        test('should return only custom props tempalte when file is externally owned', async () => {
            const custom = 'custom';
            const ent = [{ templateKey: 'e1' }, { templateKey: 'e2' }];
            const templates = [...ent, { templateKey: 'securityClassification-6VMVochwUWo' }];
            expect(metadata.getUserAddableTemplates(custom, templates, true, true)).toEqual(['custom']);
        });
        test('should return all templates for file owner minus classification', async () => {
            const custom = 'custom';
            const ent = [{ templateKey: 'e1' }, { templateKey: 'e2' }];
            const templates = [...ent, { templateKey: 'securityClassification-6VMVochwUWo' }];
            expect(metadata.getUserAddableTemplates(custom, templates, true)).toEqual(['custom', ...ent]);
        });
        test('should return all templates for file owner minus hidden ones', async () => {
            const custom = 'custom';
            const ent = [{ templateKey: 'e1', hidden: true }, { templateKey: 'e2' }];
            const templates = [...ent, { templateKey: 'securityClassification-6VMVochwUWo' }];
            expect(metadata.getUserAddableTemplates(custom, templates, true)).toEqual([
                'custom',
                { templateKey: 'e2' },
            ]);
        });
    });

    describe('extractClassification()', () => {
        test('should extract and cache classification and return filtered instances', async () => {
            const cache = new Cache();

            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getClassificationCacheKey = jest.fn().mockReturnValueOnce('cache_id_classification');

            expect(
                metadata.extractClassification('id', [
                    { $template: 'foo' },
                    { $template: 'bad' },
                    { $template: 'securityClassification-6VMVochwUWo' },
                ]),
            ).toEqual([{ $template: 'foo' }, { $template: 'bad' }]);
            expect(metadata.getClassificationCacheKey).toHaveBeenCalledWith('id');
            expect(cache.get('cache_id_classification')).toEqual({ $template: 'securityClassification-6VMVochwUWo' });
        });
        test('should return instances if no classification found', async () => {
            const cache = new Cache();

            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getClassificationCacheKey = jest.fn().mockReturnValueOnce('cache_id_classification');

            expect(metadata.extractClassification('id', [{ $template: 'foo' }, { $template: 'bad' }])).toEqual([
                { $template: 'foo' },
                { $template: 'bad' },
            ]);
            expect(metadata.getClassificationCacheKey).not.toHaveBeenCalled();
            expect(cache.get('cache_id_classification')).toBeUndefined();
        });
    });

    describe('getTemplateForInstance()', () => {
        const templatesFromServer = [
            { id: 1, scope: 'global', templateKey: 'global1' },
            { id: 2, scope: 'enterprise', templateKey: 'enterprise2' },
            { id: 3, scope: 'enterprise', templateKey: 'enterprise3' },
            { id: 4, scope: 'enterprise', templateKey: 'enterprise4' },
            { id: 5, scope: 'global', templateKey: 'global5' },
            { id: 6, scope: 'global', templateKey: 'global6' },
        ];

        test('should return undefined when no global template found', async () => {
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $scope: 'global',
                    $template: 'foo',
                },
                templatesFromServer,
            );
            expect(result).toBeNull();
        });

        test('should return found enterprise template', async () => {
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $scope: 'enterprise',
                    $template: 'enterprise2',
                },
                templatesFromServer,
            );
            expect(result.template).toBe(templatesFromServer[1]);
            expect(result.isExternallyOwned).toBe(false);
        });

        test('should return templates scoped to instance id', async () => {
            metadata.getTemplates = jest.fn().mockResolvedValueOnce(['collabed_template']);
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $scope: 'enterprise',
                    $template: 'foobar',
                },
                templatesFromServer,
            );
            expect(result.template).toBe('collabed_template');
            expect(result.isExternallyOwned).toBe(true);
            expect(metadata.getTemplates).toBeCalledWith('id', 'enterprise', 'instanceId', true);
        });

        test('should match namespace-only instance by namespace when scope is undefined', async () => {
            const namespaceTemplate = {
                id: 7,
                templateKey: 'namespaced1',
                namespace: 'enterprise_123.box.extract',
            };
            const scopeLessWrongMatch = {
                id: 8,
                templateKey: 'namespaced1',
            };
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $template: 'namespaced1',
                    $namespace: 'enterprise_123.box.extract',
                },
                [scopeLessWrongMatch, namespaceTemplate],
            );
            expect(result.template).toBe(namespaceTemplate);
            expect(result.isExternallyOwned).toBe(false);
        });

        test('should fetch schema by instance id for unmatched same-enterprise child namespace', async () => {
            const fetchedTemplate = {
                id: 9,
                templateKey: 'childTpl',
                namespace: 'enterprise_123.legal',
            };
            metadata.getTemplates = jest.fn().mockResolvedValueOnce([fetchedTemplate]);
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $template: 'childTpl',
                    $namespace: 'enterprise_123.legal',
                },
                templatesFromServer,
                'enterprise_123',
            );
            expect(result.template).toBe(fetchedTemplate);
            expect(result.isExternallyOwned).toBe(false);
            expect(metadata.getTemplates).toBeCalledWith('id', 'enterprise_123.legal', 'instanceId', false);
        });

        test('should mark namespace-only foreign enterprise templates as externally owned', async () => {
            const fetchedTemplate = {
                id: 10,
                templateKey: 'foreignTpl',
                namespace: 'enterprise_999.legal',
            };
            metadata.getTemplates = jest.fn().mockResolvedValueOnce([fetchedTemplate]);
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $template: 'foreignTpl',
                    $namespace: 'enterprise_999.legal',
                },
                templatesFromServer,
                'enterprise_123',
            );
            expect(result.template).toBe(fetchedTemplate);
            expect(result.isExternallyOwned).toBe(true);
            expect(metadata.getTemplates).toBeCalledWith('id', 'enterprise_999.legal', 'instanceId', true);
        });

        test('should match a scope-only global instance to a box.metadata template without another fetch', async () => {
            metadata.getTemplates = jest.fn();
            const boxMetadataTemplate = {
                id: 11,
                templateKey: 'properties',
                namespace: METADATA_NAMESPACE_GLOBAL,
            };
            const result = await metadata.getTemplateForInstance(
                'id',
                {
                    $id: 'instanceId',
                    $scope: 'global',
                    $template: 'properties',
                },
                [boxMetadataTemplate],
            );
            expect(result.template).toBe(boxMetadataTemplate);
            expect(metadata.getTemplates).not.toHaveBeenCalled();
        });
    });

    describe('getEditors()', () => {
        test('should build and return editors with valid templates', async () => {
            const instances = [
                {
                    $id: '1',
                    $scope: 'global',
                    $template: 'global1',
                },
                {
                    $id: '2',
                    $scope: 'enterprise',
                    $template: 'enterprise2',
                },
                {
                    $id: '3',
                    $scope: 'enterprise',
                    $template: 'enterprise3',
                },
                {
                    $id: '4',
                    $scope: 'global',
                    $template: 'custom',
                },
                {
                    $id: '5',
                    $scope: 'global',
                    $template: 'bogus',
                },
            ];

            metadata.createEditor = jest
                .fn()
                .mockReturnValueOnce('editor1')
                .mockReturnValueOnce('editor2')
                .mockReturnValueOnce('editor3')
                .mockReturnValueOnce('editor4');
            metadata.getTemplateForInstance = jest
                .fn()
                .mockResolvedValueOnce({ template: 'template1', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template2', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template3', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template4', isExternallyOwned: false })
                .mockResolvedValueOnce(undefined);

            const editors = await metadata.getEditors('id', instances, {}, [], [], true);
            expect(editors).toEqual(['editor1', 'editor2', 'editor3', 'editor4']);

            expect(metadata.createEditor).toBeCalledTimes(4);
            expect(metadata.createEditor.mock.calls[0][0]).toBe(instances[0]);
            expect(metadata.createEditor.mock.calls[0][1]).toBe('template1');
            expect(metadata.createEditor.mock.calls[0][2]).toBe(true);
            expect(metadata.createEditor.mock.calls[1][0]).toBe(instances[1]);
            expect(metadata.createEditor.mock.calls[1][1]).toBe('template2');
            expect(metadata.createEditor.mock.calls[1][2]).toBe(true);
            expect(metadata.createEditor.mock.calls[2][0]).toBe(instances[2]);
            expect(metadata.createEditor.mock.calls[2][1]).toBe('template3');
            expect(metadata.createEditor.mock.calls[2][2]).toBe(true);
            expect(metadata.createEditor.mock.calls[3][0]).toBe(instances[3]);
            expect(metadata.createEditor.mock.calls[3][1]).toBe('template4');
            expect(metadata.createEditor.mock.calls[3][2]).toBe(true);

            expect(metadata.getTemplateForInstance).toBeCalledTimes(5);
            expect(metadata.getTemplateForInstance.mock.calls[0][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[0][1]).toBe(instances[0]);
            expect(metadata.getTemplateForInstance.mock.calls[0][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[1][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[1][1]).toBe(instances[1]);
            expect(metadata.getTemplateForInstance.mock.calls[1][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[2][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[2][1]).toBe(instances[2]);
            expect(metadata.getTemplateForInstance.mock.calls[2][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[3][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[3][1]).toBe(instances[3]);
            expect(metadata.getTemplateForInstance.mock.calls[3][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[4][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[4][1]).toBe(instances[4]);
            expect(metadata.getTemplateForInstance.mock.calls[4][2]).toEqual([{}]);
        });
    });

    describe('getTemplateInstances()', () => {
        test('should build and return Metadata Template Instances with valid data', async () => {
            const instances = [
                {
                    $id: '1',
                    $scope: 'global',
                    $template: 'global1',
                },
                {
                    $id: '2',
                    $scope: 'enterprise',
                    $template: 'enterprise2',
                },
                {
                    $id: '3',
                    $scope: 'enterprise',
                    $template: 'enterprise3',
                },
                {
                    $id: '4',
                    $scope: 'global',
                    $template: 'custom',
                },
                {
                    $id: '5',
                    $scope: 'global',
                    $template: 'bogus',
                },
            ];

            metadata.createTemplateInstance = jest
                .fn()
                .mockReturnValueOnce('templateInstance1')
                .mockReturnValueOnce('templateInstance2')
                .mockReturnValueOnce('templateInstance3')
                .mockReturnValueOnce('templateInstance4');
            metadata.getTemplateForInstance = jest
                .fn()
                .mockResolvedValueOnce({ template: 'template1', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template2', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template3', isExternallyOwned: false })
                .mockResolvedValueOnce({ template: 'template4', isExternallyOwned: false })
                .mockResolvedValueOnce(undefined);

            const templateInstances = await metadata.getTemplateInstances('id', instances, {}, [], [], true);
            expect(templateInstances).toEqual([
                'templateInstance1',
                'templateInstance2',
                'templateInstance3',
                'templateInstance4',
            ]);

            expect(metadata.createTemplateInstance).toBeCalledTimes(4);
            expect(metadata.createTemplateInstance.mock.calls[0][0]).toBe(instances[0]);
            expect(metadata.createTemplateInstance.mock.calls[0][1]).toBe('template1');
            expect(metadata.createTemplateInstance.mock.calls[1][0]).toBe(instances[1]);
            expect(metadata.createTemplateInstance.mock.calls[1][1]).toBe('template2');
            expect(metadata.createTemplateInstance.mock.calls[2][0]).toBe(instances[2]);
            expect(metadata.createTemplateInstance.mock.calls[2][1]).toBe('template3');
            expect(metadata.createTemplateInstance.mock.calls[3][0]).toBe(instances[3]);
            expect(metadata.createTemplateInstance.mock.calls[3][1]).toBe('template4');

            expect(metadata.getTemplateForInstance).toBeCalledTimes(5);
            expect(metadata.getTemplateForInstance.mock.calls[0][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[0][1]).toBe(instances[0]);
            expect(metadata.getTemplateForInstance.mock.calls[0][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[1][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[1][1]).toBe(instances[1]);
            expect(metadata.getTemplateForInstance.mock.calls[1][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[2][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[2][1]).toBe(instances[2]);
            expect(metadata.getTemplateForInstance.mock.calls[2][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[3][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[3][1]).toBe(instances[3]);
            expect(metadata.getTemplateForInstance.mock.calls[3][2]).toEqual([{}]);
            expect(metadata.getTemplateForInstance.mock.calls[4][0]).toBe('id');
            expect(metadata.getTemplateForInstance.mock.calls[4][1]).toBe(instances[4]);
            expect(metadata.getTemplateForInstance.mock.calls[4][2]).toEqual([{}]);
        });

        test('should pass isConfidenceScoreEnabled to createTemplateInstance', async () => {
            const instances = [{ $id: '1', $scope: 'enterprise', $template: 'enterprise1' }];

            metadata.createTemplateInstance = jest.fn().mockReturnValueOnce('templateInstance1');
            metadata.getTemplateForInstance = jest
                .fn()
                .mockResolvedValueOnce({ template: 'template1', isExternallyOwned: false });

            await metadata.getTemplateInstances('id', instances, {}, [], [], true, true);

            expect(metadata.createTemplateInstance).toBeCalledTimes(1);
            // 5th argument (index 4) is isConfidenceScoreEnabled
            expect(metadata.createTemplateInstance.mock.calls[0][4]).toBe(true);
        });

        test('should pass isConfidenceScoreEnabled=false to createTemplateInstance by default', async () => {
            const instances = [{ $id: '1', $scope: 'enterprise', $template: 'enterprise1' }];

            metadata.createTemplateInstance = jest.fn().mockReturnValueOnce('templateInstance1');
            metadata.getTemplateForInstance = jest
                .fn()
                .mockResolvedValueOnce({ template: 'template1', isExternallyOwned: false });

            await metadata.getTemplateInstances('id', instances, {}, [], [], true);

            expect(metadata.createTemplateInstance).toBeCalledTimes(1);
            expect(metadata.createTemplateInstance.mock.calls[0][4]).toBe(false);
        });
    });

    describe('getMetadata()', () => {
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.getMetadata({}, jest.fn(), jest.fn(), true);
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA);
            expect(metadata.errorHandler).toBeCalledWith('error');
            expect(metadata.successHandler).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions object', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.getMetadata({ id: 'id' }, jest.fn(), jest.fn(), true);
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA);
            expect(metadata.errorHandler).toBeCalledWith('error');
            expect(metadata.successHandler).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should not make request and and return cached data', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();
            cache.set('cache_id_metadata', 'cached_metadata');

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, { refreshCache: false });

            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).not.toHaveBeenCalledWith();
            expect(metadata.getTemplates).not.toHaveBeenCalledWith();
            expect(metadata.getTemplates).not.toHaveBeenCalledWith();
            expect(metadata.getEditors).not.toHaveBeenCalledWith();
            expect(metadata.getTemplateInstances).not.toHaveBeenCalledWith();
            expect(metadata.getUserAddableTemplates).not.toHaveBeenCalledWith();
            expect(metadata.successHandler).toHaveBeenCalledWith('cached_metadata');
            expect(metadata.successHandler).toHaveBeenCalledTimes(1);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual('cached_metadata');
        });
        test('should make request and update cache and call success handler', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true);

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                undefined,
            );
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', 'enterprise', true, true);
            expect(metadata.successHandler).toHaveBeenCalledWith({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
        });
        test('should use authoritative enterpriseFqn in MIGRATION/FINAL mode', async () => {
            const file = {
                id: 'id',
                is_externally_owned: false,
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce([]);
            metadata.getEditors = jest.fn().mockResolvedValueOnce([]);
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce([]);
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterpriseRoot');
            metadata.extractClassification = jest.fn().mockReturnValueOnce([]);
            metadata.getEnterpriseNamespaceFromInstances = jest.fn();
            metadata.metadataNamespaceMode = 'MIGRATION';

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {
                enterpriseFqn: 'enterprise_123456',
            });

            expect(metadata.metadataNamespaceMode).toBe('MIGRATION');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise_123456');
            expect(metadata.getEnterpriseNamespaceFromInstances).not.toHaveBeenCalled();
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                [],
                'custom',
                'enterpriseRoot',
                'global',
                true,
                'enterprise_123456',
            );
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', 'enterpriseRoot', true, false);
        });
        test('should request box.metadata instead of global in FINAL mode', async () => {
            const file = {
                id: 'id',
                is_externally_owned: false,
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce([]);
            metadata.getEditors = jest.fn().mockResolvedValueOnce([]);
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce([]);
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterpriseRoot');
            metadata.extractClassification = jest.fn().mockReturnValueOnce([]);
            metadata.metadataNamespaceMode = 'FINAL';

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {
                enterpriseFqn: 'enterprise_123456',
            });

            expect(metadata.metadataNamespaceMode).toBe('FINAL');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, METADATA_NAMESPACE_GLOBAL);
            expect(metadata.getTemplates).not.toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise_123456');
        });
        test('should make request and update cache and call success handler for Metadata Redesign', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataTemplateInstancesCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {}, true);

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataTemplateInstancesCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, true, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).not.toHaveBeenCalled();
            expect(metadata.getTemplateInstances).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                false,
                undefined,
            );
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', 'enterprise', true, true);
            expect(metadata.successHandler).toHaveBeenCalledWith({
                editors: [],
                templateInstances: 'templateInstances',
                templates: 'templates',
            });
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual({
                editors: [],
                templateInstances: 'templateInstances',
                templates: 'templates',
            });
        });

        test('should pass isConfidenceScoreEnabled to getInstances and getTemplateInstances when true', async () => {
            const file = {
                id: 'id',
                is_externally_owned: false,
                permissions: { can_upload: true },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            // isMetadataRedesign=true, isConfidenceScoreEnabled=true
            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {}, true, true);

            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, true, true, false);
            expect(metadata.getTemplateInstances).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                true,
                undefined,
            );
        });

        test('should pass shouldFetchDetailedMetadata to getInstances when true', async () => {
            const file = {
                id: 'id',
                is_externally_owned: false,
                permissions: { can_upload: true },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {}, true, false, true);

            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, true, false, true);
        });

        test('should pass isBoundingBoxOrConfidenceScoreReviewEnabled and shouldFetchDetailedMetadata to getInstances when both are true', async () => {
            const file = {
                id: 'id',
                is_externally_owned: false,
                permissions: { can_upload: true },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {}, true, true, true);

            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, true, true, true);
        });

        test('should make request and update cache and call success handler after returning cached value when refreshCache is true', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();
            cache.set('cache_id_metadata', 'cached_metadata');

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, { refreshCache: true });

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                undefined,
            );
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', 'enterprise', true, true);
            expect(metadata.successHandler).toHaveBeenCalledTimes(2);
            expect(metadata.successHandler).toHaveBeenCalledWith('cached_metadata');
            expect(metadata.successHandler).toHaveBeenCalledWith({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
        });
        test('should ignore cache and make request and update cache and call success handler when forceFetch is true', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();
            cache.set('cache_id_metadata', 'cached_metadata');

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, { forceFetch: true });

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                undefined,
            );
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', 'enterprise', true, true);
            expect(metadata.successHandler).toHaveBeenCalledTimes(1);
            expect(metadata.successHandler).not.toHaveBeenCalledWith('cached_metadata');
            expect(metadata.successHandler).toHaveBeenCalledWith({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
        });
        test('should make request and update cache and call success handler with metadata feature off', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), false);

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).not.toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                [],
                'global',
                true,
                undefined,
            );
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).toHaveBeenCalledWith('custom', [], false, true);
            expect(metadata.successHandler).toHaveBeenCalledTimes(1);
            expect(metadata.successHandler).toHaveBeenCalledWith({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toEqual({
                editors: 'editors',
                templateInstances: [],
                templates: 'templates',
            });
        });
        test('should call error handler on an error', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockRejectedValueOnce('error');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true);

            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.getEditors).not.toHaveBeenCalled();
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).toHaveBeenCalledWith('error');
            expect(cache.get('cache_id_metadata')).toBeUndefined();
        });
        test('should not call any callback or update the cache when destroyed', async () => {
            const file = {
                id: 'id',
                is_externally_owned: true,
                permissions: {
                    can_upload: true,
                },
            };

            const cache = new Cache();
            cache.set('cache_id_metadata', 'cached_metadata');

            metadata.errorHandler = jest.fn();
            metadata.successHandler = jest.fn();
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('cache_id_metadata');
            metadata.getInstances = jest.fn().mockResolvedValueOnce('instances');
            metadata.getEditors = jest.fn().mockResolvedValueOnce('editors');
            metadata.getTemplateInstances = jest.fn().mockResolvedValueOnce('templateInstances');
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValueOnce('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValueOnce('templates');
            metadata.getTemplates = jest.fn().mockResolvedValueOnce('global').mockResolvedValueOnce('enterprise');
            metadata.extractClassification = jest.fn().mockReturnValueOnce('filteredInstances');

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, { forceFetch: true });

            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.getInstances).toHaveBeenCalledWith(file.id, false, false, false);
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'global');
            expect(metadata.getTemplates).toHaveBeenCalledWith(file.id, 'enterprise');
            expect(metadata.extractClassification).toBeCalledWith('id', 'instances');
            expect(metadata.getEditors).toHaveBeenCalledWith(
                file.id,
                'filteredInstances',
                'custom',
                'enterprise',
                'global',
                true,
                undefined,
            );
            expect(metadata.getTemplateInstances).not.toHaveBeenCalled();
            expect(metadata.getUserAddableTemplates).toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_metadata')).toBeUndefined();
        });
    });

    describe('getSkills()', () => {
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.getSkills({}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_FETCH_SKILLS);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should not make request but get skills from cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
                metadata: {
                    global: {
                        boxSkillsCards: {
                            cards: [],
                        },
                    },
                },
            };
            const cache = new Cache();
            cache.set('cache_id_skills', ['card1', 'card2']);

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: { cards: 'cards' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.getSkills(file, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).not.toHaveBeenCalled();
            expect(metadata.xhr.get).not.toHaveBeenCalled();
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(['card1', 'card2']);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });
        test('should not make request but get skills from file and call success handler and ignore cache', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
                metadata: {
                    global: {
                        boxSkillsCards: {
                            cards: ['card3', 'card4'],
                        },
                    },
                },
            };
            const cache = new Cache();
            cache.set('cache_id_skills', ['card1', 'card2']);

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: { cards: 'cards' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.getSkills(file, success, error, true);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).not.toHaveBeenCalled();
            expect(metadata.xhr.get).not.toHaveBeenCalled();
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(['card3', 'card4']);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_skills')).toEqual(['card3', 'card4']);
        });
        test('should make request and update cache and success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            cache.set('cache_id_skills', ['card1', 'card2']);

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: { cards: ['card3', 'card4'] } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.getSkills(file, success, error, true);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(['card3', 'card4']);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_skills')).toEqual(['card3', 'card4']);
        });
        test('should make request but update cache or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            cache.set('cache_id_skills', ['card1', 'card2']);

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: { cards: ['card3', 'card4'] } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.getSkills(file, success, error, true);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('cache_id_skills')).toBeUndefined();
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            cache.set('cache_id_skills', ['card1', 'card2']);
            const xhrError = new Error('error');

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.getSkills(file, success, error, true);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
            expect(cache.get('cache_id_skills')).toBeUndefined();
        });
    });

    describe('updateSkills()', () => {
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateSkills({}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_SKILLS);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateSkills({ id: 'id' }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_SKILLS);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateSkills({ id: 'id', permissions: {} }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_SKILLS);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should make request and call merge and success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cacheSet = jest.fn();

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: { cards: 'cards' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce({ set: cacheSet });
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateSkills(file, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(cacheSet).toHaveBeenCalledWith('cache_id_skills', 'cards');
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getCacheKey).toHaveBeenCalledWith(file.id);

            expect(metadata.getSkillsCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.merge).toHaveBeenCalledWith('cache_id', 'metadata.global.boxSkillsCards', {
                cards: 'cards',
            });
            expect(metadata.successHandler).toHaveBeenCalledWith('cards');
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });
        test('should make request but not merge or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cacheSet = jest.fn();

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: { cards: 'cards' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce({ set: cacheSet });
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateSkills(file, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(cacheSet).not.toHaveBeenCalled();
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getCacheKey).not.toHaveBeenCalled();

            expect(metadata.getSkillsCacheKey).not.toHaveBeenCalled();
            expect(metadata.merge).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cacheSet = jest.fn();
            const xhrError = new Error('error');

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce({ set: cacheSet });
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getSkillsCacheKey = jest.fn().mockReturnValueOnce('cache_id_skills');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateSkills(file, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'global', 'boxSkillsCards');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(cacheSet).not.toHaveBeenCalled();
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getCacheKey).not.toHaveBeenCalled();

            expect(metadata.getSkillsCacheKey).not.toHaveBeenCalled();
            expect(metadata.merge).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
        });
    });

    describe('updateMetadata()', () => {
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadata({}, {}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadata({ id: 'id' }, {}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadata({ id: 'id', permissions: {} }, {}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback with a bad permissions error when can upload is false', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadata(
                { id: 'id', permissions: { can_upload: false } },
                {},
                {},
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should make request and update cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
                type: 'file',
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateMetadata(file, template, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.createEditor).toHaveBeenCalledWith('foo', template, true);
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(updatedMetadata);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [updatedMetadata],
            });
        });
        test('should make request but not update cache or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
                type: 'file',
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateMetadata(file, template, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.createEditor).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
                type: 'file',
            };
            const ops = [{ op: 'add' }, { op: 'test' }];
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const xhrError = new Error('error');

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateMetadata(file, template, ops, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.createEditor).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
        });
    });

    describe('bulkUpdateMetadata()', () => {
        test('should call updateMetadata for each item and call successHandler when all succeed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const items = [
                { id: '1', name: 'file1', permissions: { can_upload: true }, type: 'file' },
                { id: '2', name: 'file2', permissions: { can_upload: true }, type: 'file' },
            ];
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const ops = [[{ op: 'replace', path: '/foo', value: 'a' }], [{ op: 'replace', path: '/foo', value: 'b' }]];

            metadata.updateMetadata = jest.fn().mockResolvedValue(undefined);
            metadata.isDestroyed = jest.fn().mockReturnValue(false);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.bulkUpdateMetadata(items, template, ops, success, error);

            expect(metadata.errorCode).toBe(ERROR_CODE_UPDATE_METADATA);
            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.updateMetadata).toHaveBeenCalledTimes(2);
            expect(metadata.updateMetadata).toHaveBeenNthCalledWith(
                1,
                items[0],
                template,
                ops[0],
                success,
                error,
                true,
            );
            expect(metadata.updateMetadata).toHaveBeenNthCalledWith(
                2,
                items[1],
                template,
                ops[1],
                success,
                error,
                true,
            );
            expect(metadata.isDestroyed).toHaveBeenCalledTimes(1);
            expect(metadata.successHandler).toHaveBeenCalledTimes(1);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });

        test('should call errorHandler with aggregated error when any update fails', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const items = [
                { id: '1', name: 'file1', permissions: { can_upload: true }, type: 'file' },
                { id: '2', name: 'file2', permissions: { can_upload: true }, type: 'file' },
            ];
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const ops = [[], []];

            metadata.updateMetadata = jest
                .fn()
                .mockResolvedValueOnce(undefined)
                .mockRejectedValueOnce(new Error('mock error'));
            metadata.isDestroyed = jest.fn().mockReturnValue(false);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.bulkUpdateMetadata(items, template, ops, success, error);

            expect(metadata.updateMetadata).toHaveBeenCalledTimes(2);
            expect(metadata.errorHandler).toHaveBeenCalledTimes(1);
            const errArg = metadata.errorHandler.mock.calls[0][0];
            expect(errArg).toBeInstanceOf(Error);
            expect(errArg.message).toContain('Failed to update metadata');
            expect(errArg.message).toContain('mock error');
            expect(metadata.successHandler).not.toHaveBeenCalled();
        });

        test('should not call successHandler when destroyed after successful updates', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const items = [
                { id: '1', name: 'file1', permissions: { can_upload: true }, type: 'file' },
                { id: '2', name: 'file2', permissions: { can_upload: true }, type: 'file' },
            ];
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const ops = [[], []];

            metadata.updateMetadata = jest.fn().mockResolvedValue(undefined);
            metadata.isDestroyed = jest.fn().mockReturnValue(true);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.bulkUpdateMetadata(items, template, ops, success, error);

            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });

        test('should not call errorHandler when destroyed after failure', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const items = [
                { id: '1', name: 'file1', permissions: { can_upload: true }, type: 'file' },
                { id: '2', name: 'file2', permissions: { can_upload: true }, type: 'file' },
            ];
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const ops = [[], []];

            metadata.updateMetadata = jest.fn().mockRejectedValue(new Error('mock error'));
            metadata.isDestroyed = jest.fn().mockReturnValue(true);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.bulkUpdateMetadata(items, template, ops, success, error);

            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });
    });

    describe('updateMetadataRedesign()', () => {
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadataRedesign(
                { permissions: { can_upload: true } },
                {},
                {},
                successCallback,
                errorCallback,
            );

            expect(errorCallback).toHaveBeenCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toHaveBeenCalled();
            expect(ErrorUtil.getBadItemError).toHaveBeenCalledTimes(1);
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadataRedesign({ id: 'id' }, {}, {}, successCallback, errorCallback);

            expect(errorCallback).toHaveBeenCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toHaveBeenCalled();
            expect(ErrorUtil.getBadItemError).toHaveBeenCalledTimes(1);
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadataRedesign({ id: 'id', permissions: {} }, {}, {}, successCallback, errorCallback);

            expect(errorCallback).toHaveBeenCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toHaveBeenCalled();
            expect(ErrorUtil.getBadPermissionsError).toHaveBeenCalledTimes(1);
        });
        test('should call error callback with a bad permissions error when can upload is false', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.updateMetadataRedesign(
                { id: 'id', permissions: { can_upload: false } },
                {},
                {},
                successCallback,
                errorCallback,
            );

            expect(errorCallback).toHaveBeenCalledWith('error', ERROR_CODE_UPDATE_METADATA);
            expect(successCallback).not.toHaveBeenCalled();
            expect(ErrorUtil.getBadPermissionsError).toHaveBeenCalledTimes(1);
        });
        test('should make request and update cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const ops = [{ op: 'add', path: '/field2', value: 'baz' }, { op: 'test' }];
            const cache = new Cache();

            const existingMetadataInstance = {
                scope: 'scope',
                templateKey: 'templateKey',
                id: '123',
                fields: [{ key: 'foo', value: 'bar' }],
            };

            const updatedMetadata = {
                ...existingMetadataInstance,
                fields: [
                    { key: 'foo', value: 'bar' },
                    { key: 'fied2', value: 'baz' },
                ],
            };

            cache.set('template_instances_id', {
                templateInstances: [existingMetadataInstance],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataTemplateInstancesCacheKey = jest.fn().mockReturnValueOnce('template_instances_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateMetadataRedesign(file, updatedMetadata, ops, success, error);

            expect(metadata.successCallback).toEqual(success);
            expect(metadata.errorCallback).toEqual(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.put).toHaveBeenCalledWith({
                url: 'url',
                headers: { 'Content-Type': 'application/json-patch+json' },
                id: 'file_id',
                data: ops,
            });
            expect(metadata.isDestroyed).toHaveBeenCalledTimes(1);
            expect(metadata.getCache).toHaveBeenCalledTimes(1);
            expect(metadata.getMetadataTemplateInstancesCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledTimes(1);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('template_instances_id')).toEqual({
                templateInstances: [updatedMetadata],
            });
        });
        test('should update cache by namespace when scope is absent', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const ops = [{ op: 'add', path: '/field1', value: 'updated' }];
            const cache = new Cache();

            const otherNamespaceInstance = {
                namespace: 'enterprise_123',
                templateKey: 'otherTemplate',
                id: '111',
                fields: [{ key: 'field1', value: 'keep' }],
            };
            const existingMetadataInstance = {
                namespace: 'enterprise_123.legal',
                templateKey: 'templateKey',
                id: '123',
                fields: [{ key: 'field1', value: 'old' }],
            };
            const updatedMetadata = {
                ...existingMetadataInstance,
                fields: [{ key: 'field1', value: 'updated' }],
            };

            cache.set('template_instances_id', {
                templateInstances: [otherNamespaceInstance, existingMetadataInstance],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.put = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataTemplateInstancesCacheKey = jest.fn().mockReturnValueOnce('template_instances_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.updateMetadataRedesign(file, updatedMetadata, ops, success, error);

            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'enterprise_123.legal', 'templateKey');
            expect(cache.get('template_instances_id')).toEqual({
                templateInstances: [otherNamespaceInstance, updatedMetadata],
            });
        });
    });

    describe('createMetadata()', () => {
        test('should call error callback with a bad item error when no file', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata(undefined, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no template', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata({}, undefined, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata({}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata({ id: 'id' }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata({ id: 'id', permissions: {} }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback with a bad permissions error when can upload is false', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata(
                { id: 'id', permissions: { can_upload: false } },
                {},
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback when file is externally owned and template isnt global', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata(
                {
                    id: 'id',
                    permissions: { can_upload: true },
                    is_externally_owned: true,
                },
                { scope: 'global', template: 'foo' },
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback when file is externally owned and template isnt properties', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadata(
                {
                    id: 'id',
                    permissions: { can_upload: true },
                    is_externally_owned: true,
                },
                { scope: 'blah', template: 'properties' },
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should make request and update cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.createEditor).toHaveBeenCalledWith('foo', template, true);
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(updatedMetadata);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata, updatedMetadata],
            });
        });
        test('should make request but not update cache or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.createEditor).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const xhrError = new Error('error');
            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'baz',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.createEditor = jest.fn().mockReturnValueOnce(updatedMetadata);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.createEditor).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
        });
    });

    describe('createMetadataRedesign()', () => {
        test('should call error callback with a bad item error when no file', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign(undefined, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no template', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign({}, undefined, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign({}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign({ id: 'id' }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign({ id: 'id', permissions: {} }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback with a bad permissions error when can upload is false', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign(
                { id: 'id', permissions: { can_upload: false } },
                {},
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback when file is externally owned and template isnt global', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign(
                {
                    id: 'id',
                    permissions: { can_upload: true },
                    is_externally_owned: true,
                },
                { scope: 'global', template: 'foo' },
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback when file is externally owned and template isnt properties', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.createMetadataRedesign(
                {
                    id: 'id',
                    permissions: { can_upload: true },
                    is_externally_owned: true,
                },
                { scope: 'blah', template: 'properties' },
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_CREATE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should make request and update cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey', fields: [] };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            const updatedMetadata = {
                ...template,
                type: undefined,
            };

            cache.set('template_instances_id', {
                templateInstances: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataTemplateInstancesCacheKey = jest.fn().mockReturnValueOnce('template_instances_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();
            await metadata.createMetadataRedesign(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataTemplateInstancesCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalledWith(updatedMetadata);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('template_instances_id')).toEqual({
                templateInstances: [priorMetadata, updatedMetadata],
            });
        });
        test('should make request but not update cache or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey', fields: [] };

            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            cache.set('metadata_id', {
                templateInstances: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                templateInstances: [priorMetadata],
            });
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey', fields: [] };
            const xhrError = new Error('error');
            const priorMetadata = {
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            cache.set('metadata_id', {
                templateInstances: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {},
            });
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                templateInstances: [priorMetadata],
            });
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
        });

        test('should not include $details when isConfidenceScoreEnabled is false', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        confidenceScore: { value: 1, level: 'HIGH', isAccepted: false },
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: { invoiceDate: '2024-01-15' },
            });
        });

        test('should include $details with confidence scores when isConfidenceScoreEnabled is true and fields have confidenceScore', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        confidenceScore: { value: 1, level: 'HIGH', isAccepted: false },
                    },
                    {
                        key: 'totalAmount',
                        type: 'float',
                        value: '100.50',
                        confidenceScore: { value: 0.85, level: 'MEDIUM', isAccepted: true },
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    invoiceDate: '2024-01-15',
                    totalAmount: 100.5,
                    $details: {
                        invoiceDate: {
                            confidenceScore: 1,
                            confidenceLevel: 'HIGH',
                        },
                        totalAmount: {
                            confidenceScore: 0.85,
                            confidenceLevel: 'MEDIUM',
                            process: 'AI_ACCEPTED',
                        },
                    },
                },
            });
        });

        test('should include process as AI_ACCEPTED only when isAccepted is true', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'vendorName',
                        type: 'string',
                        value: 'Acme Corp',
                        confidenceScore: { value: 0.95, level: 'HIGH', isAccepted: true },
                    },
                    {
                        key: 'invoiceNumber',
                        type: 'string',
                        value: 'INV-001',
                        confidenceScore: { value: 0.5, level: 'LOW', isAccepted: false },
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    vendorName: 'Acme Corp',
                    invoiceNumber: 'INV-001',
                    $details: {
                        vendorName: {
                            confidenceScore: 0.95,
                            confidenceLevel: 'HIGH',
                            process: 'AI_ACCEPTED',
                        },
                        invoiceNumber: {
                            confidenceScore: 0.5,
                            confidenceLevel: 'LOW',
                        },
                    },
                },
            });
        });

        test('should not include $details when isConfidenceScoreEnabled is true but no fields have confidenceScore', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: { invoiceDate: '2024-01-15' },
            });
        });

        test('should include stringified targetLocation in $details when field has targetLocation', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const targetLocation = [
                {
                    itemId: '123',
                    page: 1,
                    text: 'California',
                    boundingBox: { left: 0.1, top: 0.2, right: 0.3, bottom: 0.4 },
                },
            ];
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'state',
                        type: 'string',
                        value: 'California',
                        confidenceScore: { value: 0.9, level: 'HIGH', isAccepted: false },
                        targetLocation,
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    state: 'California',
                    $details: {
                        state: {
                            confidenceScore: 0.9,
                            confidenceLevel: 'HIGH',
                            targetLocation: JSON.stringify(targetLocation),
                        },
                    },
                },
            });
        });

        test('should include targetLocation with process when isAccepted is true', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const targetLocation = [
                {
                    itemId: '456',
                    page: 2,
                    text: '$500.00',
                    boundingBox: { left: 0.5, top: 0.6, right: 0.7, bottom: 0.8 },
                },
            ];
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'totalAmount',
                        type: 'float',
                        value: '500',
                        confidenceScore: { value: 0.95, level: 'HIGH', isAccepted: true },
                        targetLocation,
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    totalAmount: 500,
                    $details: {
                        totalAmount: {
                            confidenceScore: 0.95,
                            confidenceLevel: 'HIGH',
                            process: 'AI_ACCEPTED',
                            targetLocation: JSON.stringify(targetLocation),
                        },
                    },
                },
            });
        });

        test('should not include targetLocation in $details when field has no targetLocation', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        confidenceScore: { value: 1, level: 'HIGH', isAccepted: false },
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    invoiceDate: '2024-01-15',
                    $details: {
                        invoiceDate: {
                            confidenceScore: 1,
                            confidenceLevel: 'HIGH',
                        },
                    },
                },
            });
        });

        test('should handle mix of fields with and without targetLocation', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const targetLocation = [
                {
                    itemId: '789',
                    page: 1,
                    text: 'Acme Corp',
                    boundingBox: { left: 0.1, top: 0.1, right: 0.5, bottom: 0.2 },
                },
            ];
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'vendorName',
                        type: 'string',
                        value: 'Acme Corp',
                        confidenceScore: { value: 0.99, level: 'HIGH', isAccepted: true },
                        targetLocation,
                    },
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-06-01',
                        confidenceScore: { value: 0.7, level: 'MEDIUM', isAccepted: false },
                    },
                    {
                        key: 'notes',
                        type: 'string',
                        value: 'Some notes',
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    vendorName: 'Acme Corp',
                    invoiceDate: '2024-06-01',
                    notes: 'Some notes',
                    $details: {
                        vendorName: {
                            confidenceScore: 0.99,
                            confidenceLevel: 'HIGH',
                            process: 'AI_ACCEPTED',
                            targetLocation: JSON.stringify(targetLocation),
                        },
                        invoiceDate: {
                            confidenceScore: 0.7,
                            confidenceLevel: 'MEDIUM',
                        },
                    },
                },
            });
        });

        test('should only add $details for fields that have confidenceScore, skipping those without', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        confidenceScore: { value: 1, level: 'HIGH', isAccepted: false },
                    },
                    {
                        key: 'notes',
                        type: 'string',
                        value: 'Some notes',
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    invoiceDate: '2024-01-15',
                    notes: 'Some notes',
                    $details: {
                        invoiceDate: {
                            confidenceScore: 1,
                            confidenceLevel: 'HIGH',
                        },
                    },
                },
            });
        });

        test('should include process as AI_EXTRACTED in $details when field has isExtracted', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        isExtracted: true,
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    invoiceDate: '2024-01-15',
                    $details: {
                        invoiceDate: {
                            process: 'AI_EXTRACTED',
                        },
                    },
                },
            });
        });

        test('should prefer AI_ACCEPTED over AI_EXTRACTED when field is both extracted and accepted', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'invoiceDate',
                        type: 'string',
                        value: '2024-01-15',
                        isExtracted: true,
                        confidenceScore: { value: 0.9, level: 'HIGH', isAccepted: true },
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    invoiceDate: '2024-01-15',
                    $details: {
                        invoiceDate: {
                            confidenceScore: 0.9,
                            confidenceLevel: 'HIGH',
                            process: 'AI_ACCEPTED',
                        },
                    },
                },
            });
        });

        test('should include targetLocation in $details when field has targetLocation but no confidenceScore', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const targetLocation = [
                {
                    itemId: '999',
                    page: 3,
                    text: 'Some text',
                    boundingBox: { left: 0.2, top: 0.3, right: 0.4, bottom: 0.5 },
                },
            ];
            const template = {
                scope: 'scope',
                templateKey: 'templateKey',
                fields: [
                    {
                        key: 'state',
                        type: 'string',
                        value: 'California',
                        targetLocation,
                    },
                ],
            };

            cache.set('metadata_id', { templateInstances: [] });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.post = jest.fn().mockReturnValueOnce({ data: { $type: 'type' } });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.createMetadataRedesign(file, template, success, error, true);

            expect(metadata.xhr.post).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
                data: {
                    state: 'California',
                    $details: {
                        state: {
                            targetLocation: JSON.stringify(targetLocation),
                        },
                    },
                },
            });
        });
    });

    describe('deleteMetadata()', () => {
        test('should call error callback with a bad item error when no file', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata(undefined, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no template', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata({}, undefined, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no id', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata({}, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad item error when no permissions', () => {
            jest.spyOn(ErrorUtil, 'getBadItemError').mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata({ id: 'id' }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadItemError).toBeCalled();
        });
        test('should call error callback with a bad permissions error', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata({ id: 'id', permissions: {} }, {}, successCallback, errorCallback);
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should call error callback with a bad permissions error when can upload is false', () => {
            ErrorUtil.getBadPermissionsError = jest.fn().mockReturnValueOnce('error');
            const successCallback = jest.fn();
            const errorCallback = jest.fn();
            metadata.deleteMetadata(
                { id: 'id', permissions: { can_upload: false } },
                {},
                successCallback,
                errorCallback,
            );
            expect(errorCallback).toBeCalledWith('error', ERROR_CODE_DELETE_METADATA);
            expect(successCallback).not.toBeCalled();
            expect(ErrorUtil.getBadPermissionsError).toBeCalled();
        });
        test('should make request and update cache and call success handler', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                template,
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.delete = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.deleteMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.delete).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [],
            });
        });
        test('should make request and update metadataInstances cache if isMetadataRedesign', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { id: '123', scope: 'scope', templateKey: 'templateKey' };

            cache.set('template_instances_id', {
                templateInstances: [{ ...template, templateId: '123' }],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.delete = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataTemplateInstancesCacheKey = jest.fn().mockReturnValueOnce('template_instances_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.deleteMetadata(file, template, success, error, true);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.delete).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).toHaveBeenCalled();
            expect(metadata.getMetadataTemplateInstancesCacheKey).toHaveBeenCalledWith(file.id);
            expect(metadata.successHandler).toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('template_instances_id')).toEqual({
                templateInstances: [],
            });
        });
        test('should make request but not update cache or call success handler when destroyed', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };

            const priorMetadata = {
                template,
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.delete = jest.fn().mockReturnValueOnce({ data: 'foo' });
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(true);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.deleteMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.delete).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
        });
        test('should make request and call error handler for error', async () => {
            const success = jest.fn();
            const error = jest.fn();
            const file = {
                id: 'id',
                permissions: {
                    can_upload: true,
                },
            };
            const cache = new Cache();
            const template = { scope: 'scope', templateKey: 'templateKey' };
            const xhrError = new Error('error');
            const priorMetadata = {
                template,
                instance: {
                    id: 'instance_id',
                    data: {
                        foo: 'bar',
                    },
                },
            };

            cache.set('metadata_id', {
                editors: [priorMetadata],
            });

            metadata.getMetadataUrl = jest.fn().mockReturnValueOnce('url');
            metadata.xhr.delete = jest.fn().mockReturnValueOnce(Promise.reject(xhrError));
            metadata.isDestroyed = jest.fn().mockReturnValueOnce(false);
            metadata.getCache = jest.fn().mockReturnValueOnce(cache);
            metadata.getCacheKey = jest.fn().mockReturnValueOnce('cache_id');
            metadata.getMetadataCacheKey = jest.fn().mockReturnValueOnce('metadata_id');
            metadata.merge = jest.fn().mockReturnValueOnce('file');
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();

            await metadata.deleteMetadata(file, template, success, error);

            expect(metadata.successCallback).toBe(success);
            expect(metadata.errorCallback).toBe(error);
            expect(metadata.getMetadataUrl).toHaveBeenCalledWith(file.id, 'scope', 'templateKey');
            expect(metadata.xhr.delete).toHaveBeenCalledWith({
                url: 'url',
                id: 'file_id',
            });
            expect(metadata.isDestroyed).not.toHaveBeenCalled();
            expect(metadata.getCache).not.toHaveBeenCalled();
            expect(metadata.getMetadataCacheKey).not.toHaveBeenCalled();
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(cache.get('metadata_id')).toEqual({
                editors: [priorMetadata],
            });
            expect(metadata.errorHandler).toHaveBeenCalledWith(xhrError);
        });
    });

    describe('getMetadataSuggestions()', () => {
        test('should return metadata suggestions when called with valid parameters', async () => {
            const suggestionsFromServer = {
                stringFieldKey: 'fieldVal1',
                floatFieldKey: 124.0,
                enumFieldKey: 'EnumOptionKey',
                multiSelectFieldKey: ['multiSelectOption1', 'multiSelectOption5'],
            };
            metadata.getMetadataSuggestionsUrl = jest.fn().mockReturnValueOnce('suggestions_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    $scope: 'enterprise',
                    $templateKey: 'templateKey',
                    suggestions: suggestionsFromServer,
                },
            });

            const suggestions = await metadata.getMetadataSuggestions('id', TYPE_FILE, 'enterprise', 'templateKey');

            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_SUGGESTIONS);
            expect(suggestions).toEqual(suggestionsFromServer);
            expect(metadata.getMetadataSuggestionsUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'suggestions_url',
                id: 'file_id',
                params: {
                    item: `file_id`,
                    scope: 'enterprise',
                    template_key: 'templateKey',
                    confidence: METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                },
            });
        });

        test('should throw an error if id is missing', async () => {
            await expect(() =>
                metadata.getMetadataSuggestions(
                    '',
                    TYPE_FILE,
                    'enterprise',
                    'templateKey',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                ),
            ).rejects.toThrow(ErrorUtil.getBadItemError());
        });

        test('should throw an error if type is not "file"', async () => {
            await expect(() =>
                metadata.getMetadataSuggestions(
                    'id',
                    'folder',
                    'enterprise',
                    'templateKey',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                ),
            ).rejects.toThrow(ErrorUtil.getBadItemError());
        });

        test('should throw an error if scope is missing', async () => {
            await expect(() =>
                metadata.getMetadataSuggestions(
                    'id',
                    TYPE_FILE,
                    '',
                    'templateKey',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                ),
            ).rejects.toThrow(new Error('Missing scope'));
        });

        test('should throw an error if templateKey is missing', async () => {
            await expect(() =>
                metadata.getMetadataSuggestions(
                    'id',
                    TYPE_FILE,
                    'enterprise',
                    '',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                ),
            ).rejects.toThrow(new Error('Missing templateKey'));
        });

        test('should throw an error if confidence level is missing or invalid', async () => {
            await expect(() =>
                metadata.getMetadataSuggestions('id', TYPE_FILE, 'enterprise', 'templateKey', 'high'),
            ).rejects.toThrow(new Error(`Invalid confidence level: "high"`));
        });

        test('should throw an error if no suggestions were found', async () => {
            const suggestionsFromServer = [];

            metadata.getMetadataSuggestionsUrl = jest.fn().mockReturnValueOnce('suggestions_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({
                data: {
                    $scope: 'enterprise',
                    $templateKey: 'templateKey',
                    suggestions: suggestionsFromServer,
                },
            });

            await expect(() =>
                metadata.getMetadataSuggestions('id', TYPE_FILE, 'enterprise', 'templateKey'),
            ).rejects.toThrow(new Error('No suggestions found.'));

            expect(metadata.errorCode).toBe(ERROR_CODE_EMPTY_METADATA_SUGGESTIONS);
            expect(metadata.getMetadataSuggestionsUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'suggestions_url',
                id: 'file_id',
                params: {
                    item: `file_id`,
                    scope: 'enterprise',
                    template_key: 'templateKey',
                    confidence: METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                },
            });
        });

        test('should return empty array of suggestions when error is 400', async () => {
            const error = new Error();
            error.status = 400;
            metadata.getMetadataSuggestionsUrl = jest.fn().mockReturnValueOnce('suggestions_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let suggestions;
            try {
                suggestions = await metadata.getMetadataSuggestions(
                    'id',
                    TYPE_FILE,
                    'enterprise',
                    'templateKey',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                );
            } catch (e) {
                expect(e.status).toEqual(400);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_SUGGESTIONS);
            expect(suggestions).toEqual([]);
            expect(metadata.getMetadataSuggestionsUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'suggestions_url',
                id: 'file_id',
                params: {
                    item: `file_id`,
                    scope: 'enterprise',
                    template_key: 'templateKey',
                    confidence: METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                },
            });
        });

        test('should throw error when error is not 400', async () => {
            const error = new Error();
            error.status = 401;
            metadata.getMetadataSuggestionsUrl = jest.fn().mockReturnValueOnce('suggestions_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce(Promise.reject(error));
            let suggestions;
            try {
                suggestions = await metadata.getMetadataSuggestions(
                    'id',
                    TYPE_FILE,
                    'enterprise',
                    'templateKey',
                    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                );
            } catch (e) {
                expect(e.status).toEqual(401);
            }
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_SUGGESTIONS);
            expect(suggestions).toBeUndefined();
            expect(metadata.getMetadataSuggestionsUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'suggestions_url',
                id: 'file_id',
                params: {
                    item: `file_id`,
                    scope: 'enterprise',
                    template_key: 'templateKey',
                    confidence: METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
                },
            });
        });
    });

    describe('getMetadataOptions()', () => {
        test('should return metadata options when called with valid parameters', async () => {
            const response = {
                entries: [
                    {
                        id: '1',
                        display_name: 'Foo',
                        level: 0,
                        ancestors: [{ id: '2', display_name: 'Bar', level: 1 }],
                        deprecated: false,
                        selectable: true,
                    },
                ],
                next_marker: 'next_marker',
                result_count: 1,
            };
            const abortController = new AbortController();

            metadata.getMetadataOptionsUrl = jest.fn().mockReturnValueOnce('options_url');
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: response });

            const options: TreeQueryInput = {
                marker: 'current_marker',
                signal: abortController.signal,
                searchInput: 'search_term',
                onlySelectableOptions: false,
                ancestorId: '123',
                level: 1,
            };

            const metadataOptions = await metadata.getMetadataOptions(
                'id',
                'enterprise',
                'templateKey',
                'fieldKey',
                0,
                options,
            );

            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_OPTIONS);
            expect(metadataOptions).toEqual(response);
            expect(metadata.getMetadataOptionsUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                url: 'options_url',
                id: 'file_id',
                params: {
                    ancestor: '123',
                    level: 1,
                    limit: 100,
                    marker: 'current_marker',
                    'only-selectable-options': false,
                    query: 'search_term',
                },
            });
        });

        test('should build getMetadataOptionsUrl correctly', async () => {
            const url = metadata.getMetadataOptionsUrl('enterprise', 'templateKey', 'fieldKey');

            expect(url).toBe(
                'https://api.box.com/2.0/metadata_templates/enterprise/templateKey/fields/fieldKey/options',
            );
        });

        test('should throw an error if id is missing', async () => {
            await expect(() =>
                metadata.getMetadataOptions('', 'enterprise', 'templateKey', 'fieldKey', 'level', {}),
            ).rejects.toThrow(ErrorUtil.getBadItemError());
        });

        test('should throw an error if scope is missing', async () => {
            await expect(() =>
                metadata.getMetadataOptions('id', '', 'templateKey', 'fieldKey', 'level', {}),
            ).rejects.toThrow(new Error('Missing scope'));
        });

        test('should throw an error if templateKey is missing', async () => {
            await expect(() =>
                metadata.getMetadataOptions('id', 'enterprise', '', 'fieldKey', 'level', {}),
            ).rejects.toThrow(new Error('Missing templateKey'));
        });

        test('should throw an error if fieldKey is missing', async () => {
            await expect(() =>
                metadata.getMetadataOptions('id', 'enterprise', 'templateKey', '', 'level', {}),
            ).rejects.toThrow(new Error('Missing fieldKey'));
        });

        test('should throw an error if level is missing', async () => {
            await expect(() =>
                metadata.getMetadataOptions('id', 'enterprise', 'templateKey', 'fieldKey', '', {}),
            ).rejects.toThrow(new Error('Missing level'));
        });

        test('should abort when onabort is called', async () => {
            const abortController = new AbortController();

            const options = {
                marker: null,
                signal: abortController.signal,
                searchInput: '',
            };

            metadata.xhr.get = jest.fn().mockReturnValueOnce(new Promise(() => {}));

            metadata.getMetadataOptions('id', 'enterprise', 'templateKey', 'fieldKey', 0, options);

            abortController.abort();

            expect(handleOnAbort).toHaveBeenCalled();
        });
    });
    describe('getMetadataTaxonomy', () => {
        const scope = 'enterprise';
        const taxonomyKey = '12345';
        const fileID = 'id';

        test('should build getMetadataTaxonomyUrl correctly', () => {
            const url = metadata.getMetadataTaxonomyUrl(scope, taxonomyKey);

            expect(url).toBe(`https://api.box.com/2.0/metadata_taxonomies/${scope}/${taxonomyKey}`);
        });

        test('should fetch metadata taxonomy successfully', async () => {
            const mockResponse = {
                displayName: 'Geography',
                namespace: 'my_enterprise',
                id: 'this-is-a-taxonomy-id',
                key: 'geography',
                levels: [
                    {
                        displayName: 'Independent Nations States',
                        description: 'Country',
                        level: 1,
                    },
                    {
                        displayName: 'States of a Specific Country',
                        description: 'State',
                        level: 2,
                    },
                ],
            };
            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: mockResponse });
            metadata.getMetadataTaxonomyUrl = jest.fn().mockReturnValueOnce('taxonomy_url');

            const result = await metadata.getMetadataTaxonomy(fileID, scope, taxonomyKey);

            expect(result).toEqual(mockResponse);
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TAXONOMY);
            expect(metadata.getMetadataTaxonomyUrl).toHaveBeenCalled();
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                id: 'file_id',
                url: 'taxonomy_url',
            });
        });

        test('should throw an error if id is missing', async () => {
            await expect(() => metadata.getMetadataTaxonomy('', scope, taxonomyKey)).rejects.toThrow(
                ErrorUtil.getBadItemError(),
            );
        });

        test('should throw an error if scope is missing', async () => {
            await expect(metadata.getMetadataTaxonomy(fileID, '', taxonomyKey)).rejects.toThrow('Missing scope');
        });

        test('should throw an error if taxonomyKey is missing', async () => {
            await expect(metadata.getMetadataTaxonomy(fileID, scope, '')).rejects.toThrow('Missing taxonomyKey');
        });

        test('should set the correct error code', async () => {
            try {
                await metadata.getMetadataTaxonomy(scope, taxonomyKey);
            } catch (error) {
                // Ignore error
            }

            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TAXONOMY);
        });
    });
    describe('getMetadataTaxonomyNode', () => {
        const fileID = 'id';
        const scope = 'enterprise';
        const taxonomyKey = '12345';
        const nodeID = '67890';

        test('should build getMetadataTaxonomyNodeUrl correctly', () => {
            const url = metadata.getMetadataTaxonomyNodeUrl(scope, taxonomyKey, nodeID, true);
            const noAncestorsUrl = metadata.getMetadataTaxonomyNodeUrl(scope, taxonomyKey, nodeID, false);

            expect(url).toBe(
                `https://api.box.com/2.0/metadata_taxonomies/${scope}/${taxonomyKey}/nodes/${nodeID}?include-ancestors=true`,
            );
            expect(noAncestorsUrl).toBe(
                `https://api.box.com/2.0/metadata_taxonomies/${scope}/${taxonomyKey}/nodes/${nodeID}`,
            );
        });

        test('should fetch metadata taxonomy node successfully with ancestors', async () => {
            const mockResponse = {
                id: 'this-is-a-node-id',
                displayName: 'Florida',
                level: 2,
                createdAt: '2024-10-09 13:04:28',
                updatedAt: '2024-10-09 13:04:28',
                ancestors: [
                    {
                        id: 'this-is-a-parent-node-id',
                        displayName: 'United States',
                        level: 1,
                    },
                ],
            };

            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: mockResponse });
            metadata.getMetadataTaxonomyNodeUrl = jest.fn().mockReturnValueOnce('node_url');

            const result = await metadata.getMetadataTaxonomyNode(fileID, scope, taxonomyKey, nodeID, true);

            expect(result).toEqual(mockResponse);
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE);
            expect(metadata.getMetadataTaxonomyNodeUrl).toHaveBeenCalledWith(scope, taxonomyKey, nodeID, true);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                id: 'file_id',
                url: 'node_url',
            });
        });

        test('should fetch metadata taxonomy node successfully without ancestors', async () => {
            const noAncestorsMock = {
                id: 'this-is-a-node-id',
                displayName: 'Florida',
                level: 2,
                createdAt: '2024-10-09 13:04:28',
                updatedAt: '2024-10-09 13:04:28',
            };

            metadata.xhr.get = jest.fn().mockReturnValueOnce({ data: noAncestorsMock });
            metadata.getMetadataTaxonomyNodeUrl = jest.fn().mockReturnValueOnce('node_url');

            const result = await metadata.getMetadataTaxonomyNode(fileID, scope, taxonomyKey, nodeID);

            expect(result).toEqual(noAncestorsMock);
            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE);
            expect(metadata.getMetadataTaxonomyNodeUrl).toHaveBeenCalledWith(scope, taxonomyKey, nodeID, undefined);
            expect(metadata.xhr.get).toHaveBeenCalledWith({
                id: 'file_id',
                url: 'node_url',
            });
        });

        test('should throw an error if id is missing', async () => {
            await expect(() => metadata.getMetadataTaxonomyNode('', scope, taxonomyKey, nodeID)).rejects.toThrow(
                ErrorUtil.getBadItemError(),
            );
        });

        test('should throw an error if scope is missing', async () => {
            await expect(metadata.getMetadataTaxonomyNode(fileID, '', taxonomyKey, nodeID)).rejects.toThrow(
                'Missing scope',
            );
        });

        test('should throw an error if taxonomyKey is missing', async () => {
            await expect(metadata.getMetadataTaxonomyNode(fileID, scope, '', nodeID)).rejects.toThrow(
                'Missing taxonomyKey',
            );
        });

        test('should throw an error if nodeID is missing', async () => {
            await expect(metadata.getMetadataTaxonomyNode(fileID, scope, taxonomyKey, '')).rejects.toThrow(
                'Missing nodeID',
            );
        });

        test('should set the correct error code', async () => {
            try {
                await metadata.getMetadataTaxonomyNode(scope, taxonomyKey, nodeID);
            } catch (error) {
                // Ignore error
            }

            expect(metadata.errorCode).toBe(ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE);
        });
    });

    describe('metadataApiHost routing', () => {
        // Verifies that a regional metadataApiHost affects metadata *instance*
        // endpoints (file/folder /metadata/...) AND metadata template endpoints
        // (/metadata_templates/...), but NOT taxonomy endpoints
        // (/metadata_taxonomies/...) or suggestions.
        const apiHost = 'https://api.box.com';
        const metadataApiHost = 'https://api-jp.box.com';

        test('routes file instance endpoints to regional host', () => {
            const api = new Metadata({ apiHost, metadataApiHost });
            expect(api.getMetadataUrl('1', 'enterprise_1', 'tpl')).toBe(
                'https://api-jp.box.com/2.0/files/1/metadata/enterprise_1/tpl',
            );
        });

        test('routes folder instance endpoints to regional host', () => {
            const api = new Metadata({ apiHost, metadataApiHost });
            expect(api.getMetadataUrlForFolder('99', 'enterprise_1', 'tpl')).toBe(
                'https://api-jp.box.com/2.0/folders/99/metadata/enterprise_1/tpl',
            );
        });

        test('routes template endpoints to regional host', () => {
            const api = new Metadata({ apiHost, metadataApiHost });
            expect(api.getMetadataTemplateUrl()).toBe('https://api-jp.box.com/2.0/metadata_templates');
            expect(api.getMetadataTemplateUrlForScope('enterprise')).toBe(
                'https://api-jp.box.com/2.0/metadata_templates/enterprise',
            );
            expect(api.getMetadataTemplateSchemaUrl('tpl')).toBe(
                'https://api-jp.box.com/2.0/metadata_templates/enterprise/tpl/schema',
            );
            expect(api.getMetadataTemplateUrlForInstance('inst_id')).toBe(
                'https://api-jp.box.com/2.0/metadata_templates?metadata_instance_id=inst_id',
            );
        });

        test('keeps taxonomy, suggestions and options on apiHost', () => {
            const api = new Metadata({ apiHost, metadataApiHost });
            expect(api.getMetadataSuggestionsUrl()).toBe('https://api.box.com/2.0/metadata_instances/suggestions');
            expect(api.getMetadataOptionsUrl('enterprise', 'tpl', 'field')).toBe(
                'https://api.box.com/2.0/metadata_templates/enterprise/tpl/fields/field/options',
            );
            expect(api.getMetadataTaxonomyUrl('enterprise', 'taxKey')).toBe(
                'https://api.box.com/2.0/metadata_taxonomies/enterprise/taxKey',
            );
            expect(api.getMetadataTaxonomyNodeUrl('enterprise', 'taxKey', 'node')).toBe(
                'https://api.box.com/2.0/metadata_taxonomies/enterprise/taxKey/nodes/node',
            );
            expect(api.getTaxonomyLevelsForTemplatesUrl('metadata_taxonomies/ns/key')).toBe(
                'https://api.box.com/2.0/metadata_taxonomies/ns/key',
            );
        });

        test('full fallback when metadataApiHost is undefined (byte-identical URLs)', () => {
            const fallback = new Metadata({ apiHost });
            const baseline = new Metadata({});
            expect(fallback.getMetadataUrl('1', 'enterprise_1', 'tpl')).toBe(
                baseline.getMetadataUrl('1', 'enterprise_1', 'tpl'),
            );
            expect(fallback.getMetadataUrlForFolder('1', 'enterprise_1', 'tpl')).toBe(
                baseline.getMetadataUrlForFolder('1', 'enterprise_1', 'tpl'),
            );
            expect(fallback.getMetadataTemplateUrl()).toBe(baseline.getMetadataTemplateUrl());
            expect(fallback.getMetadataOptionsUrl('enterprise', 'tpl', 'field')).toBe(
                baseline.getMetadataOptionsUrl('enterprise', 'tpl', 'field'),
            );
            expect(fallback.getMetadataSuggestionsUrl()).toBe(baseline.getMetadataSuggestionsUrl());
        });
    });

    describe('metadataApiVersion (box-version header)', () => {
        const file = {
            id: '123',
            type: 'file',
            permissions: { can_upload: true },
        };
        const template = {
            scope: 'enterprise_1',
            templateKey: 'contract',
            fields: [{ key: 'title', type: 'string', value: 'MSA' }],
        };
        const patchOps = [{ op: 'replace', path: '/title', value: 'SOW' }];

        const createMetadataWithMockXhr = options => {
            const client = new Metadata(options);
            const cache = new Cache();
            cache.set(client.getMetadataCacheKey(file.id), { editors: [], templateInstances: [] });
            client.getCache = jest.fn().mockReturnValue(cache);
            client.xhr = {
                get: jest.fn().mockResolvedValue({ data: { entries: [], cards: [], suggestions: [{ key: 'k' }] } }),
                post: jest.fn().mockResolvedValue({ data: { $id: 'inst_1', $type: 'contract-1' } }),
                put: jest.fn().mockResolvedValue({ data: { $id: 'inst_1', cards: [] } }),
                delete: jest.fn().mockResolvedValue({ data: {} }),
            };
            return client;
        };

        test.each(['2024.0', '2027.0'])('sends box-version: %s on every metadata-api method', async version => {
            const client = createMetadataWithMockXhr({ metadataApiVersion: version });

            await client.getTemplates(file.id, 'enterprise_1');
            expect(client.xhr.get).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            await client.getSchemaByTemplateKey('contract', 'enterprise_1', file.id);
            expect(client.xhr.get).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            client.xhr.get.mockClear();
            await client.getDetailedInstancesWithHydratedTaxonomy(client.getMetadataUrl(file.id), 'file_123');
            expect(client.xhr.get).toHaveBeenCalledTimes(2);
            expect(client.xhr.get).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({
                    url: `${client.getMetadataUrl(file.id)}?view=detailed`,
                    headers: { 'box-version': version },
                }),
            );
            expect(client.xhr.get).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({
                    url: `${client.getMetadataUrl(file.id)}?view=hydrated`,
                    headers: { 'box-version': version },
                }),
            );

            client.xhr.get.mockClear();
            await client.getInstances(file.id);
            expect(client.xhr.get).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            client.xhr.get.mockClear();
            await client.getSkills(file, jest.fn(), jest.fn(), true);
            expect(client.xhr.get).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            await client.updateSkills(file, patchOps, jest.fn(), jest.fn());
            expect(client.xhr.put).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    headers: {
                        'Content-Type': 'application/json-patch+json',
                        'box-version': version,
                    },
                }),
            );

            await client.updateMetadata(file, template, patchOps, jest.fn(), jest.fn());
            expect(client.xhr.put).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    headers: {
                        'Content-Type': 'application/json-patch+json',
                        'box-version': version,
                    },
                }),
            );

            await client.updateMetadataRedesign(file, template, patchOps, jest.fn(), jest.fn());
            expect(client.xhr.put).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    headers: {
                        'Content-Type': 'application/json-patch+json',
                        'box-version': version,
                    },
                }),
            );

            await client.createMetadata(file, template, jest.fn(), jest.fn());
            expect(client.xhr.post).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            await client.createMetadataRedesign(file, template, jest.fn(), jest.fn());
            expect(client.xhr.post).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            await client.deleteMetadata(file, template, jest.fn(), jest.fn());
            expect(client.xhr.delete).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );

            // Also forwarded through getNamespacesAPI()
            client.xhr.get.mockClear();
            await client.listNamespaces(file, 'enterprise_1', { limit: 10 });
            expect(client.xhr.get).toHaveBeenLastCalledWith(
                expect.objectContaining({ headers: { 'box-version': version } }),
            );
        });

        test('never sends box-version on suggestions, options, or taxonomy methods', async () => {
            const client = createMetadataWithMockXhr({ metadataApiVersion: '2027.0' });

            await client.getMetadataSuggestions(file.id, TYPE_FILE, 'enterprise_1', 'contract');
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();

            client.xhr.get.mockClear();
            await client.getMetadataOptions(file.id, 'enterprise_1', 'contract', 'region', 0, {});
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();

            client.xhr.get.mockClear();
            await client.getMetadataTaxonomy(file.id, 'enterprise_1', 'regionTax');
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();

            client.xhr.get.mockClear();
            await client.getMetadataTaxonomies(file.id, 'enterprise_1');
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();

            client.xhr.get.mockClear();
            await client.getMetadataTaxonomyNode(file.id, 'enterprise_1', 'regionTax', 'node_1');
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();

            client.xhr.get.mockClear();
            await client.fetchTaxonomyLevels('metadata_taxonomies/enterprise_1/regionTax', file.id);
            expect(client.xhr.get.mock.calls[0][0].headers).toBeUndefined();
        });

        test('sends no box-version header on any method when metadataApiVersion is omitted', async () => {
            const client = createMetadataWithMockXhr({});

            await client.getTemplates(file.id, 'enterprise_1');
            await client.getSchemaByTemplateKey('contract', 'enterprise_1', file.id);
            await client.getDetailedInstancesWithHydratedTaxonomy(client.getMetadataUrl(file.id), 'file_123');
            await client.getInstances(file.id);
            await client.getSkills(file, jest.fn(), jest.fn(), true);
            await client.updateSkills(file, patchOps, jest.fn(), jest.fn());
            await client.updateMetadata(file, template, patchOps, jest.fn(), jest.fn());
            await client.updateMetadataRedesign(file, template, patchOps, jest.fn(), jest.fn());
            await client.createMetadata(file, template, jest.fn(), jest.fn());
            await client.createMetadataRedesign(file, template, jest.fn(), jest.fn());
            await client.deleteMetadata(file, template, jest.fn(), jest.fn());
            await client.getMetadataSuggestions(file.id, TYPE_FILE, 'enterprise_1', 'contract');
            await client.getMetadataOptions(file.id, 'enterprise_1', 'contract', 'region', 0, {});
            await client.getMetadataTaxonomy(file.id, 'enterprise_1', 'regionTax');
            await client.getMetadataTaxonomies(file.id, 'enterprise_1');
            await client.getMetadataTaxonomyNode(file.id, 'enterprise_1', 'regionTax', 'node_1');

            const allCalls = [
                ...client.xhr.get.mock.calls,
                ...client.xhr.post.mock.calls,
                ...client.xhr.put.mock.calls,
                ...client.xhr.delete.mock.calls,
            ];
            expect(allCalls.length).toBeGreaterThan(0);
            allCalls.forEach(([requestConfig]) => {
                expect(requestConfig.headers?.['box-version']).toBeUndefined();
            });
            client.xhr.put.mock.calls.forEach(([requestConfig]) => {
                expect(requestConfig.headers).toEqual({
                    'Content-Type': 'application/json-patch+json',
                });
            });
        });
    });
    describe('metadata cache separation', () => {
        const file = { id: 'id', is_externally_owned: false, permissions: { can_upload: true } };
        const template = { id: '123', scope: 'scope', templateKey: 'templateKey', fields: [] };
        const legacyKey = 'metadata_id';
        const instancesKey = 'metadata_id_template_instances';
        let cache;

        beforeEach(() => {
            cache = new Cache();
            metadata.getCache = jest.fn().mockReturnValue(cache);
            metadata.successHandler = jest.fn();
            metadata.errorHandler = jest.fn();
            metadata.xhr = {
                put: jest.fn().mockResolvedValue({ data: {} }),
                post: jest.fn().mockResolvedValue({ data: { $type: 'type' } }),
                delete: jest.fn().mockResolvedValue({ data: {} }),
            };
        });

        const mockFetches = () => {
            metadata.getInstances = jest.fn().mockResolvedValue([]);
            metadata.getTemplates = jest.fn().mockResolvedValue([]);
            metadata.getEditors = jest.fn().mockResolvedValue(['editor']);
            metadata.getTemplateInstances = jest.fn().mockResolvedValue(['instance']);
            metadata.getCustomPropertiesTemplate = jest.fn().mockReturnValue('custom');
            metadata.getUserAddableTemplates = jest.fn().mockReturnValue([]);
            metadata.extractClassification = jest.fn().mockReturnValue([]);
        };

        test('getMetadata should not cache or call callbacks when destroyed during the fetch', async () => {
            mockFetches();
            metadata.isDestroyed = jest.fn().mockReturnValue(true);

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true);

            expect(cache.has(legacyKey)).toBe(false);
            expect(metadata.successHandler).not.toHaveBeenCalled();
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });

        test('getMetadata should keep the legacy and template instances payloads in separate cache entries', async () => {
            mockFetches();

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true);
            expect(cache.get(legacyKey).editors).toEqual(['editor']);
            expect(cache.has(instancesKey)).toBe(false);

            await metadata.getMetadata(file, jest.fn(), jest.fn(), true, {}, true);
            expect(cache.get(instancesKey).templateInstances).toEqual(['instance']);
            expect(cache.get(legacyKey).editors).toEqual(['editor']);
        });

        test('redesign mutations should update the template instances entry and unset the legacy entry', async () => {
            const ops = [{ op: 'add', path: '/field1', value: 'v' }];
            const seed = () => {
                cache.set(legacyKey, { editors: ['editor'], templateInstances: [] });
                cache.set(instancesKey, { editors: [], templateInstances: [] });
            };

            seed();
            await metadata.createMetadataRedesign(file, template, jest.fn(), jest.fn());
            expect(cache.get(instancesKey).templateInstances).toHaveLength(1);
            expect(cache.has(legacyKey)).toBe(false);

            seed();
            cache.set(instancesKey, { templateInstances: [{ ...template }] });
            await metadata.updateMetadataRedesign(file, { ...template, fields: [] }, ops, jest.fn(), jest.fn());
            expect(cache.has(legacyKey)).toBe(false);
            expect(cache.has(instancesKey)).toBe(true);

            seed();
            cache.set(instancesKey, { templateInstances: [{ ...template }] });
            await metadata.deleteMetadata(file, template, jest.fn(), jest.fn(), true);
            expect(cache.get(instancesKey).templateInstances).toEqual([]);
            expect(cache.has(legacyKey)).toBe(false);

            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });

        test('mutations should succeed without throwing when the cache entry is missing', async () => {
            await metadata.createMetadata(file, template, jest.fn(), jest.fn());
            await metadata.createMetadataRedesign(file, template, jest.fn(), jest.fn());
            await metadata.deleteMetadata(file, template, jest.fn(), jest.fn());
            await metadata.deleteMetadata(file, template, jest.fn(), jest.fn(), true);

            expect(metadata.successHandler).toHaveBeenCalledTimes(4);
            expect(metadata.errorHandler).not.toHaveBeenCalled();
        });
    });
});
