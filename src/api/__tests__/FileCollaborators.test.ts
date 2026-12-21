import FileCollaborators, {
    isCollaboratorFilterTooLong,
    MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH,
    MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH,
} from '../FileCollaborators';

import type { APIOptions } from '../../common/types/api';

let fileCollaborators: FileCollaborators;

describe('api/FileCollaborators', () => {
    beforeEach(() => {
        fileCollaborators = new FileCollaborators({} as APIOptions);
    });

    describe('getUrl()', () => {
        test('should throw when collaborators api url without id', () => {
            expect(() => {
                fileCollaborators.getUrl(undefined);
            }).toThrow();
        });
        test('should return correct collaborators api url with id', () => {
            expect(fileCollaborators.getUrl('foo')).toBe('https://api.box.com/2.0/files/foo/collaborators');
        });
    });

    describe('successHandler()', () => {
        test('should return API response with properly formatted data', () => {
            const collaborator = {
                id: 123,
                name: 'Kanye West',
                login: 'foo@bar.com',
                type: 'user',
            };
            const response = {
                next_marker: null,
                entries: [collaborator],
            };

            fileCollaborators.successCallback = jest.fn();

            const formattedResponse = {
                ...response,
                entries: [
                    {
                        id: 123,
                        name: 'Kanye West',
                        item: {
                            id: 123,
                            name: 'Kanye West',
                            login: 'foo@bar.com',
                            email: 'foo@bar.com',
                            type: 'user',
                        },
                    },
                ],
            };

            fileCollaborators.successHandler(response as unknown as Parameters<FileCollaborators['successHandler']>[0]);

            expect(fileCollaborators.successCallback).toBeCalledWith(formattedResponse);
        });
    });

    describe('getCollaboratorsWithQuery', () => {
        beforeEach(() => {
            fileCollaborators.getFileCollaborators = jest.fn();
        });

        test.each(['', ' ', '   ', null])('should short circuit if there is no search string', string => {
            fileCollaborators.getCollaboratorsWithQuery('file_id', jest.fn(), jest.fn(), string);

            expect(fileCollaborators.getFileCollaborators).not.toBeCalled();
        });

        test('should call the file collaborators api withoutGroups', () => {
            const searchStr = 'foo';
            const successCb = jest.fn();
            const errorCb = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCb, errorCb, searchStr);

            expect(fileCollaborators.getFileCollaborators).toBeCalledWith('file_id', successCb, errorCb, {
                filter_term: searchStr,
                include_groups: false,
                include_uploader_collabs: false,
                respect_hidden_collabs: false,
            });
        });

        test('should get collaborators with groups', () => {
            const searchStr = 'foo';
            const includeGroups = true;
            const successCb = jest.fn();
            const errorCb = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCb, errorCb, searchStr, { includeGroups });

            expect(fileCollaborators.getFileCollaborators).toBeCalledWith('file_id', successCb, errorCb, {
                filter_term: searchStr,
                include_groups: true,
                include_uploader_collabs: false,
                respect_hidden_collabs: false,
            });
        });

        test('should get collaborators respecting hidden collaborators', () => {
            const searchStr = 'foo';
            const respectHiddenCollabs = true;
            const successCb = jest.fn();
            const errorCb = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCb, errorCb, searchStr, {
                respectHiddenCollabs,
            });

            expect(fileCollaborators.getFileCollaborators).toBeCalledWith('file_id', successCb, errorCb, {
                filter_term: searchStr,
                include_groups: false,
                include_uploader_collabs: false,
                respect_hidden_collabs: true,
            });
        });

        test('should allow a 100-character search term when includeGroups is false', () => {
            const searchTerm = 'a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH);
            const successCallback = jest.fn();
            const errorCallback = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCallback, errorCallback, searchTerm);

            expect(fileCollaborators.getFileCollaborators).toHaveBeenCalledWith(
                'file_id',
                successCallback,
                errorCallback,
                {
                    filter_term: searchTerm,
                    include_groups: false,
                    include_uploader_collabs: false,
                    respect_hidden_collabs: false,
                },
            );
            expect(successCallback).not.toHaveBeenCalled();
        });

        test('should resolve with empty entries without fetching when search term exceeds 100 characters and includeGroups is false', () => {
            const searchTerm = 'a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH + 1);
            const successCallback = jest.fn();
            const errorCallback = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCallback, errorCallback, searchTerm);

            expect(fileCollaborators.getFileCollaborators).not.toHaveBeenCalled();
            expect(successCallback).toHaveBeenCalledWith({ entries: [], next_marker: null });
            expect(errorCallback).not.toHaveBeenCalled();
        });

        test('should allow a 255-character search term when includeGroups is true', () => {
            const searchTerm = 'a'.repeat(MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH);
            const successCallback = jest.fn();
            const errorCallback = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCallback, errorCallback, searchTerm, {
                includeGroups: true,
            });

            expect(fileCollaborators.getFileCollaborators).toHaveBeenCalledWith(
                'file_id',
                successCallback,
                errorCallback,
                {
                    filter_term: searchTerm,
                    include_groups: true,
                    include_uploader_collabs: false,
                    respect_hidden_collabs: false,
                },
            );
            expect(successCallback).not.toHaveBeenCalled();
        });

        test('should resolve with empty entries without fetching when search term exceeds 255 characters and includeGroups is true', () => {
            const searchTerm = 'a'.repeat(MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH + 1);
            const successCallback = jest.fn();
            const errorCallback = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery('file_id', successCallback, errorCallback, searchTerm, {
                includeGroups: true,
            });

            expect(fileCollaborators.getFileCollaborators).not.toHaveBeenCalled();
            expect(successCallback).toHaveBeenCalledWith({ entries: [], next_marker: null });
            expect(errorCallback).not.toHaveBeenCalled();
        });

        test('should count Unicode code points rather than UTF-16 code units against the length limit', () => {
            const maximumLengthEmojiSearchTerm = '😀'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH);
            const overLimitEmojiSearchTerm = '😀'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH + 1);
            const successCallback = jest.fn();

            fileCollaborators.getCollaboratorsWithQuery(
                'file_id',
                successCallback,
                jest.fn(),
                maximumLengthEmojiSearchTerm,
            );
            expect(fileCollaborators.getFileCollaborators).toHaveBeenCalledTimes(1);

            fileCollaborators.getCollaboratorsWithQuery(
                'file_id',
                successCallback,
                jest.fn(),
                overLimitEmojiSearchTerm,
            );
            expect(fileCollaborators.getFileCollaborators).toHaveBeenCalledTimes(1);
            expect(successCallback).toHaveBeenCalledWith({ entries: [], next_marker: null });
        });
    });

    describe('isCollaboratorFilterTooLong()', () => {
        test('should enforce user and group code-point limits', () => {
            expect(isCollaboratorFilterTooLong('a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH))).toBe(false);
            expect(isCollaboratorFilterTooLong('a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH + 1))).toBe(true);
            expect(isCollaboratorFilterTooLong('a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH * 3))).toBe(true);
            expect(
                isCollaboratorFilterTooLong('a'.repeat(MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH), {
                    isGroupSearchEnabled: true,
                }),
            ).toBe(false);
            expect(
                isCollaboratorFilterTooLong('a'.repeat(MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH + 1), {
                    isGroupSearchEnabled: true,
                }),
            ).toBe(true);
            expect(isCollaboratorFilterTooLong('😀'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH))).toBe(false);
            expect(isCollaboratorFilterTooLong('😀'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH + 1))).toBe(true);
        });
    });
});
