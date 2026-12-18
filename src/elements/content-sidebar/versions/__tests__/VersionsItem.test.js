import * as React from 'react';
import { userEvent } from '@testing-library/user-event';
import { screen, render } from '../../../../test-utils/testing-library';
import messages from '../messages';
import selectors from '../../../common/selectors/version';
import VersionsItem from '../VersionsItem';
import { FILE_REQUEST_NAME, PLACEHOLDER_USER, VERSION_UPLOAD_ACTION } from '../../../../constants';

jest.mock('../../../../utils/dom', () => ({
    ...jest.requireActual('../../../../utils/dom'),
    scrollIntoView: jest.fn(),
}));

const checkExpectedActionButtonVisibility = (permissionButtonText, isVisible) => {
    if (isVisible) {
        expect(screen.queryByText(permissionButtonText)).toBeVisible();
    } else {
        expect(screen.queryByText(permissionButtonText)).not.toBeInTheDocument();
    }
};

describe('elements/content-sidebar/versions/VersionsItem', () => {
    const defaultDate = new Date('2019-03-01T00:00:00');
    const defaultUser = { name: 'Test User', id: 10 };
    const promotedByUser = { name: 'Promote User', id: 13 };
    const restoreDate = new Date('2019-05-01T00:00:00');
    const restoreUser = { name: 'Restore User', id: 12 };
    const trashedDate = new Date('2019-04-01T00:00:00');
    const trashedUser = { name: 'Delete User', id: 11 };
    const unknownUser = 'Unknown';
    const defaults = {
        created_at: defaultDate,
        extension: 'docx',
        id: '12345',
        is_download_available: true,
        modified_at: defaultDate,
        modified_by: defaultUser,
        permissions: {
            can_delete: true,
            can_preview: true,
        },
        size: 10240,
        version_number: '1',
    };
    const getVersion = (overrides = {}) => ({
        ...defaults,
        ...overrides,
    });
    const renderComponent = (props = {}) => render(<VersionsItem fileId="123" version={defaults} {...props} />);

    beforeEach(() => {
        selectors.getVersionAction = jest.fn().mockReturnValue(VERSION_UPLOAD_ACTION);
        selectors.getVersionUser = jest.fn().mockReturnValue(defaultUser);
    });

    describe('render', () => {
        test.each`
            action       | showDelete | showDownload | showPreview | showPromote | showRestore
            ${'delete'}  | ${false}   | ${false}     | ${false}    | ${false}    | ${true}
            ${'restore'} | ${true}    | ${true}      | ${true}     | ${true}     | ${false}
            ${'upload'}  | ${true}    | ${true}      | ${true}     | ${true}     | ${false}
        `(
            "should show actions correctly when the version's action is $action",
            async ({ action, showDelete, showDownload, showPreview, showPromote, showRestore }) => {
                selectors.getVersionAction.mockReturnValueOnce(action);

                renderComponent({
                    version: getVersion({
                        permissions: {
                            can_delete: true,
                            can_download: true,
                            can_preview: true,
                            can_upload: true,
                        },
                    }),
                });

                const actions = screen.getByRole('button', { name: 'Toggle Actions Menu' });
                const button = screen.getByTestId('versions-item-button');

                await userEvent.click(actions);

                expect(button.getAttribute('aria-disabled')).toBe((!showPreview).toString());
                checkExpectedActionButtonVisibility('Delete', showDelete);
                checkExpectedActionButtonVisibility('Download', showDownload);
                checkExpectedActionButtonVisibility('Make Current', showPromote);
                checkExpectedActionButtonVisibility('Preview', showPreview);
                checkExpectedActionButtonVisibility('Restore', showRestore);
                expect(screen.getByTestId('bcs-VersionsItem-info')).toBeVisible();
            },
        );

        test.each`
            permissions
            ${{ can_delete: true, can_download: true, can_preview: true, can_upload: true }}
            ${{ can_delete: true, can_download: true, can_preview: true, can_upload: false }}
            ${{ can_delete: true, can_download: true, can_preview: false, can_upload: false }}
            ${{ can_delete: true, can_download: false, can_preview: false, can_upload: false }}
            ${{ can_delete: false, can_download: true, can_preview: false, can_upload: false }}
            ${{ can_delete: false, can_download: false, can_preview: true, can_upload: false }}
            ${{ can_delete: false, can_download: false, can_preview: false, can_upload: true }}
        `('should show the correct menu items based on permissions', async ({ permissions }) => {
            renderComponent({
                version: getVersion({ permissions }),
                isArchived: false,
            });

            const actions = screen.getByRole('button', { name: 'Toggle Actions Menu' });
            const button = screen.getByTestId('versions-item-button');

            await userEvent.click(actions);

            expect(button.getAttribute('aria-disabled')).toBe((!permissions.can_preview).toString());
            checkExpectedActionButtonVisibility('Delete', permissions.can_delete);
            checkExpectedActionButtonVisibility('Download', permissions.can_download);
            checkExpectedActionButtonVisibility('Make Current', permissions.can_upload);
            checkExpectedActionButtonVisibility('Preview', permissions.can_preview);
            expect(screen.getByTestId('bcs-VersionsItem-info')).toBeVisible();
        });

        test('should render a selected version correctly', async () => {
            renderComponent({ isSelected: true });

            const actions = screen.getByRole('button', { name: 'Toggle Actions Menu' });
            const button = screen.getByTestId('versions-item-button');

            await userEvent.click(actions);

            checkExpectedActionButtonVisibility('Preview', false);
            expect(button.classList.contains('bcs-is-selected')).toBe(true);
        });

        test.each`
            versionUser         | expected
            ${defaultUser}      | ${defaultUser.name}
            ${promotedByUser}   | ${promotedByUser.name}
            ${restoreUser}      | ${restoreUser.name}
            ${trashedUser}      | ${trashedUser.name}
            ${PLACEHOLDER_USER} | ${unknownUser}
        `('should render the correct user name', ({ expected, versionUser }) => {
            selectors.getVersionUser.mockReturnValue(versionUser);

            renderComponent();

            const lastActionLog = screen.queryByTestId('bcs-VersionsItem-log');

            expect(lastActionLog).toHaveTextContent(`Uploaded by ${expected}`);
        });

        test.each`
            versionUser                                         | expected
            ${defaultUser}                                      | ${defaultUser.name}
            ${promotedByUser}                                   | ${promotedByUser.name}
            ${restoreUser}                                      | ${restoreUser.name}
            ${trashedUser}                                      | ${trashedUser.name}
            ${{ ...PLACEHOLDER_USER, name: FILE_REQUEST_NAME }} | ${messages.fileRequestDisplayName.defaultMessage}
        `('should render the correct user name if uploader_user_name present', ({ expected, versionUser }) => {
            selectors.getVersionUser.mockReturnValue(versionUser);

            renderComponent({ version: { ...defaults, uploader_display_name: FILE_REQUEST_NAME } });

            const lastActionLog = screen.queryByTestId('bcs-VersionsItem-log');

            expect(lastActionLog).toHaveTextContent(`Uploaded by ${expected}`);
        });

        test.each`
            created_at     | restored_at    | trashed_at     | expected
            ${defaultDate} | ${null}        | ${null}        | ${'Mar 1, 2019 at 12:00 AM'}
            ${defaultDate} | ${restoreDate} | ${null}        | ${'May 1, 2019 at 12:00 AM'}
            ${defaultDate} | ${restoreDate} | ${trashedDate} | ${'May 1, 2019 at 12:00 AM'}
            ${defaultDate} | ${null}        | ${trashedDate} | ${'Apr 1, 2019 at 12:00 AM'}
        `('should render the correct date and time', ({ expected, created_at, restored_at, trashed_at }) => {
            renderComponent({
                version: getVersion({
                    created_at,
                    restored_at,
                    trashed_at,
                }),
            });

            const dateTimeText = screen
                .getByTestId('bcs-VersionsItem-info')
                .getElementsByTagName('time')[0].textContent;

            expect(dateTimeText).toBe(expected);
        });

        test.each`
            versionLimit | versionNumber | isLimited
            ${1}         | ${1}          | ${true}
            ${1}         | ${5}          | ${true}
            ${5}         | ${3}          | ${true}
            ${5}         | ${7}          | ${false}
            ${10}        | ${1}          | ${false}
            ${100}       | ${3}          | ${false}
            ${Infinity}  | ${3}          | ${false}
            ${Infinity}  | ${3000}       | ${false}
        `(
            'should show version number $versionNumber with a limit of $versionLimit correctly',
            ({ isLimited, versionLimit, versionNumber }) => {
                renderComponent({
                    version: getVersion({ action: 'upload', version_number: versionNumber }),
                    versionCount: 10,
                    versionLimit,
                });
                const button = screen.getByTestId('versions-item-button');
                const actions = screen.queryByRole('button', { name: 'Toggle Actions Menu' });

                expect(button.getAttribute('aria-disabled')).toBe(isLimited.toString());
                if (isLimited) {
                    expect(actions).not.toBeInTheDocument();
                } else {
                    expect(actions).toBeVisible();
                }
            },
        );

        test.each`
            extension | isCurrent | showPreview
            ${'docx'} | ${true}   | ${true}
            ${'xlsb'} | ${true}   | ${true}
            ${'xlsm'} | ${true}   | ${true}
            ${'xlsx'} | ${true}   | ${true}
            ${'docx'} | ${false}  | ${true}
            ${'xlsb'} | ${false}  | ${false}
            ${'xlsm'} | ${false}  | ${false}
            ${'xlsx'} | ${false}  | ${false}
        `(
            'should restrict preview for non-current versions with extensions that could use the office viewer',
            async ({ extension, isCurrent, showPreview }) => {
                renderComponent({
                    isCurrent,
                    version: getVersion({ extension }),
                });

                const actions = screen.queryByRole('button', { name: 'Toggle Actions Menu' });
                const button = screen.getByTestId('versions-item-button');

                await userEvent.click(actions);

                expect(button.getAttribute('aria-disabled')).toBe((!showPreview).toString());
                checkExpectedActionButtonVisibility('Preview', showPreview);
            },
        );

        test('should disable preview if the file is watermarked', async () => {
            renderComponent({
                isWatermarked: true,
            });

            const actions = screen.queryByRole('button', { name: 'Toggle Actions Menu' });
            const button = screen.getByTestId('versions-item-button');

            await userEvent.click(actions);

            expect(button.getAttribute('aria-disabled')).toBe('true');
            checkExpectedActionButtonVisibility('Preview', false);
        });

        test('should disable actions as needed and render retention info if retention is provided', async () => {
            const dispositionAt = new Date(new Date().getTime() + 365 * 24 * 60 * 60 * 1000); // Future time
            renderComponent({
                version: getVersion({
                    retention: {
                        applied_at: defaultDate,
                        disposition_at: dispositionAt,
                        winning_retention_policy: {
                            disposition_action: 'permanently_delete',
                        },
                    },
                    permissions: {
                        can_delete: true,
                        can_download: true,
                        can_preview: true,
                        can_upload: true,
                    },
                }),
            });

            const actions = screen.queryByRole('button', { name: 'Toggle Actions Menu' });
            const retention = screen.queryByTestId('bcs-VersionsItem-retention');

            await userEvent.click(actions);

            const deleteButton = screen.queryByText('Delete');

            expect(retention).toBeVisible();
            expect(deleteButton).toBeVisible();
            expect(deleteButton.getAttribute('aria-disabled')).toBeTruthy();
        });

        test.each`
            permissions
            ${{ can_delete: true, can_download: true, can_preview: true, can_upload: true }}
            ${{ can_delete: true, can_download: true, can_preview: true, can_upload: false }}
            ${{ can_delete: true, can_download: true, can_preview: false, can_upload: true }}
            ${{ can_delete: true, can_download: false, can_preview: true, can_upload: true }}
            ${{ can_delete: false, can_download: true, can_preview: true, can_upload: true }}
            ${{ can_delete: true, can_download: true, can_preview: false, can_upload: false }}
            ${{ can_delete: true, can_download: false, can_preview: true, can_upload: false }}
            ${{ can_delete: false, can_download: true, can_preview: true, can_upload: false }}
            ${{ can_delete: false, can_download: true, can_preview: false, can_upload: true }}
            ${{ can_delete: false, can_download: false, can_preview: true, can_upload: true }}
            ${{ can_delete: false, can_download: true, can_preview: false, can_upload: false }}
            ${{ can_delete: false, can_download: false, can_preview: true, can_upload: false }}
        `(
            'should disable the correct menu items based on permissions when is archive file',
            async ({ permissions }) => {
                renderComponent({
                    version: getVersion({ permissions }),
                    isArchived: true,
                });

                const actions = screen.getByRole('button', { name: 'Toggle Actions Menu' });
                const button = screen.getByTestId('versions-item-button');

                await userEvent.click(actions);

                expect(button.getAttribute('aria-disabled')).toBe((!permissions.can_preview).toString());
                checkExpectedActionButtonVisibility('Delete', false);
                checkExpectedActionButtonVisibility('Download', permissions.can_download);
                checkExpectedActionButtonVisibility('Make Current', false);
                checkExpectedActionButtonVisibility('Preview', permissions.can_preview);
                expect(screen.getByTestId('bcs-VersionsItem-info')).toBeVisible();
            },
        );

        test.each`
            permissions
            ${{ can_delete: true, can_download: false, can_preview: false, can_upload: true }}
            ${{ can_delete: true, can_download: false, can_preview: false, can_upload: false }}
            ${{ can_delete: false, can_download: false, can_preview: false, can_upload: true }}
            ${{ can_delete: false, can_download: false, can_preview: false, can_upload: false }}
        `('should not render actions based on permissions when is archive file', ({ permissions }) => {
            renderComponent({
                version: getVersion({ permissions }),
                isArchived: true,
            });

            const actions = screen.queryByRole('button', { name: 'Toggle Actions Menu' });
            const button = screen.getByTestId('versions-item-button');

            expect(button.getAttribute('aria-disabled')).toBe((!permissions.can_preview).toString());
            expect(actions).not.toBeInTheDocument();
            expect(screen.getByTestId('bcs-VersionsItem-info')).toBeVisible();
        });

        test.each`
            action       | showDelete | showDownload | showPreview | showPromote | showRestore
            ${'restore'} | ${false}   | ${true}      | ${true}     | ${false}    | ${false}
            ${'upload'}  | ${false}   | ${true}      | ${true}     | ${false}    | ${false}
        `(
            "should show actions correctly when the version's action is $action and is archive file",
            async ({ action, showDelete, showDownload, showPreview, showPromote, showRestore }) => {
                selectors.getVersionAction.mockReturnValueOnce(action);

                renderComponent({
                    version: getVersion({
                        permissions: {
                            can_delete: true,
                            can_download: true,
                            can_preview: true,
                            can_upload: true,
                        },
                    }),
                    isArchived: true,
                });

                const actions = screen.getByRole('button', { name: 'Toggle Actions Menu' });
                const button = screen.getByTestId('versions-item-button');

                await userEvent.click(actions);

                expect(button.getAttribute('aria-disabled')).toBe((!showPreview).toString());
                checkExpectedActionButtonVisibility('Delete', showDelete);
                checkExpectedActionButtonVisibility('Download', showDownload);
                checkExpectedActionButtonVisibility('Make Current', showPromote);
                checkExpectedActionButtonVisibility('Preview', showPreview);
                checkExpectedActionButtonVisibility('Restore', showRestore);
                expect(screen.getByTestId('bcs-VersionsItem-info')).toBeVisible();
            },
        );
    });

    describe('with versionHistoryModernization enabled', () => {
        const allPermissions = { can_delete: true, can_download: true, can_preview: true, can_upload: true };
        const renderWithFlag = (props = {}) =>
            render(<VersionsItem fileId="123" version={defaults} {...props} />, {
                wrapperProps: { features: { versionHistoryModernization: { enabled: true } } },
            });
        const getMenuItemNames = async () => {
            await userEvent.click(screen.getByRole('button', { name: 'Actions for version 1' }));
            return (await screen.findAllByRole('menuitem')).map(item => item.textContent);
        };

        test('should render the shared version item instead of the legacy one', () => {
            renderWithFlag({ isCurrent: true });

            expect(screen.getByText('Uploaded by Test User')).toBeVisible();
            expect(screen.getByRole('img', { name: 'Version 1, current version' })).toBeVisible();
            expect(screen.getByText('CURRENT')).toBeVisible();
            expect(screen.queryByTestId('versions-item-button')).not.toBeInTheDocument();
            expect(screen.queryByTestId('bcs-VersionsItem-log')).not.toBeInTheDocument();
        });

        test.each`
            action       | expected
            ${'upload'}  | ${['Preview', 'Download', 'Make Current', 'Delete']}
            ${'restore'} | ${['Preview', 'Download', 'Make Current', 'Delete']}
            ${'delete'}  | ${['Restore']}
        `('should show the menu items allowed for a $action version', async ({ action, expected }) => {
            selectors.getVersionAction.mockReturnValue(action);
            renderWithFlag({ version: getVersion({ permissions: allPermissions }) });

            expect(await getMenuItemNames()).toEqual(expected);
        });

        test('should hide delete and make current for an archived file', async () => {
            renderWithFlag({ isArchived: true, version: getVersion({ permissions: allPermissions }) });

            expect(await getMenuItemNames()).toEqual(['Preview', 'Download']);
        });

        test('should call the handlers with the version id', async () => {
            const onDownload = jest.fn();
            const onPreview = jest.fn();
            renderWithFlag({ onDownload, onPreview, version: getVersion({ permissions: allPermissions }) });

            await userEvent.click(screen.getByText('Uploaded by Test User'));
            expect(onPreview).toHaveBeenCalledWith('12345');

            await getMenuItemNames();
            await userEvent.click(screen.getByRole('menuitem', { name: 'Download' }));
            expect(onDownload).toHaveBeenCalledWith('12345');
        });

        test('should report the file id as the resin item id on the row, actions and compare toggle', async () => {
            const getResinItemId = element => element.closest('[data-resin-itemid]')?.getAttribute('data-resin-itemid');
            renderWithFlag({ onCompare: jest.fn(), version: getVersion({ permissions: allPermissions }) });

            expect(getResinItemId(screen.getByText('Uploaded by Test User'))).toBe('123');
            expect(getResinItemId(screen.getByRole('button', { name: 'Compare version 1 side-by-side' }))).toBe('123');
            expect(getResinItemId(screen.getByRole('button', { name: 'Actions for version 1' }))).toBe('123');

            await getMenuItemNames();
            screen.getAllByRole('menuitem').forEach(item => {
                expect(getResinItemId(item)).toBe('123');
            });
        });

        test('should call onCompare with the version id and the new pressed state', async () => {
            const onCompare = jest.fn();
            renderWithFlag({ onCompare });

            await userEvent.click(screen.getByRole('button', { name: 'Compare version 1 side-by-side' }));

            expect(onCompare).toHaveBeenCalledWith('12345', true);
        });

        test('should press the compare toggle of the compared version', () => {
            renderWithFlag({ comparedVersionId: '12345', onCompare: jest.fn() });

            expect(screen.getByRole('button', { name: 'Compare version 1 side-by-side' })).toHaveAttribute(
                'aria-pressed',
                'true',
            );
        });

        test.each`
            scenario                         | props
            ${'without onCompare'}           | ${{}}
            ${'on the current version'}      | ${{ isCurrent: true, onCompare: jest.fn() }}
            ${'when it cannot be previewed'} | ${{ isWatermarked: true, onCompare: jest.fn() }}
            ${'over the version limit'}      | ${{ onCompare: jest.fn(), versionCount: 10, versionLimit: 5 }}
        `('should hide the compare toggle $scenario', ({ props }) => {
            renderWithFlag(props);

            expect(screen.queryByRole('button', { name: 'Compare version 1 side-by-side' })).not.toBeInTheDocument();
        });

        test('should disable the row when the version cannot be previewed', () => {
            renderWithFlag({ isWatermarked: true });

            expect(screen.getByText('Uploaded by Test User').closest('button')).toBeDisabled();
        });

        test('should hide actions and show the limit notice for a version over the limit', () => {
            renderWithFlag({ versionCount: 10, versionLimit: 5 });

            expect(screen.queryByRole('button', { name: 'Actions for version 1' })).not.toBeInTheDocument();
            expect(screen.getByText('You are limited to the last 5 versions.')).toBeVisible();
        });

        test('should show File Request as the author', () => {
            selectors.getVersionUser.mockReturnValue({ ...PLACEHOLDER_USER, name: FILE_REQUEST_NAME });
            renderWithFlag();

            expect(screen.getByText('Uploaded by File Request')).toBeVisible();
        });

        test('should show Unknown when the author has no name', () => {
            selectors.getVersionUser.mockReturnValue(PLACEHOLDER_USER);
            renderWithFlag();

            expect(screen.getByText('Uploaded by Unknown')).toBeVisible();
        });

        test('should show the promoted source version', () => {
            selectors.getVersionAction.mockReturnValue('promote');
            renderWithFlag({ version: getVersion({ version_promoted: '3' }) });

            expect(screen.getByText('Promoted from v3 by Test User')).toBeVisible();
        });

        test.each`
            retentionLength | dispositionAction       | expected
            ${'365'}        | ${'permanently_delete'} | ${/Will be deleted .+ by retention policy\./}
            ${'365'}        | ${'remove_retention'}   | ${/Retention policy expires .+\./}
            ${'indefinite'} | ${'permanently_delete'} | ${'Retained indefinitely by retention policy.'}
        `(
            'should show the retention notice for $retentionLength $dispositionAction and disable delete',
            async ({ dispositionAction, expected, retentionLength }) => {
                const dispositionAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
                renderWithFlag({
                    version: getVersion({
                        permissions: allPermissions,
                        retention: {
                            applied_at: defaultDate,
                            disposition_at: dispositionAt,
                            winning_retention_policy: {
                                disposition_action: dispositionAction,
                                retention_length: retentionLength,
                            },
                        },
                    }),
                });

                expect(document.body).toHaveTextContent(expected);

                await getMenuItemNames();
                expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
            },
        );
    });
});
