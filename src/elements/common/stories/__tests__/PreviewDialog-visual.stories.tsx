import * as React from 'react';
import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import type { Meta } from '@storybook/react';
import { useArgs } from 'storybook/preview-api';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '@box/blueprint-web';
import { DEFAULT_HOSTNAME_API } from '../../../../constants';
import { loadMockPreviewModule } from '../../../content-preview/__mocks__/ContentPreviewNavigation.mock';
import { mockEventRequest, mockFileRequest, mockUserRequest } from '../../__mocks__/mockRequests';
import PreviewDialog from '../../preview-dialog';

import { addRootElement } from '../../../../utils/storybook';

// need to import this into the story because it's usually in ContentExplorer

import '../../modal.scss';

export const basic = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    play: async ({ args, canvasElement }: { args: any; canvasElement: HTMLElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole('button', { name: 'Launch PreviewDialog' });
        await userEvent.click(button);

        expect(await screen.findByText('Book Sample.pdf')).toBeInTheDocument();
        expect(await screen.findByText('Preview of file 416044542013')).toBeInTheDocument();
        await waitFor(() => {
            expect(args.onPreview).toHaveBeenCalled();
            expect(document.querySelector('.bcpr-PreviewMask')).not.toBeInTheDocument();
        });
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    render: (args: any) => {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        const [, setArgs] = useArgs();

        const handleOpenModal = () => setArgs({ isOpen: true });

        const handleCloseModal = () => {
            setArgs({ isOpen: false });
        };

        const { appElement, rootElement } = addRootElement();

        return (
            <div>
                <PreviewDialog
                    appElement={appElement}
                    contentPreviewProps={{
                        features: { useNpmBoxContentPreview: true },
                        loadPreviewModule: loadMockPreviewModule,
                    }}
                    item={{
                        type: 'file',
                        id: '416044542013',
                        name: 'Book Sample.pdf',
                    }}
                    onCancel={handleCloseModal}
                    parentElement={rootElement}
                    currentCollection={{
                        items: [
                            {
                                type: 'file',
                                id: '416044542013',
                                name: 'Book Sample.pdf',
                                extension: 'pdf',
                                permissions: {
                                    can_download: true,
                                    can_preview: true,
                                    can_upload: false,
                                    can_comment: true,
                                    can_rename: false,
                                    can_delete: false,
                                    can_share: false,
                                    can_set_share_access: false,
                                    can_invite_collaborator: false,
                                    can_annotate: false,
                                    can_view_annotations_all: true,
                                    can_view_annotations_self: true,
                                    can_create_annotations: true,
                                    can_view_annotations: true,
                                },
                                has_collaborations: true,
                            },
                        ],
                    }}
                    {...args}
                />

                <Button onClick={handleOpenModal} variant="primary">
                    Launch PreviewDialog
                </Button>
            </div>
        );
    },
};

const meta: Meta<typeof PreviewDialog> & {
    parameters: { chromatic: { disableSnapshot: boolean }; msw: { handlers: HttpHandler[] } };
} = {
    title: 'Elements/Common/tests/PreviewDialog/visual',
    component: PreviewDialog,
    args: {
        onPreview: fn(),
        token: global.TOKEN,
    },
    parameters: {
        chromatic: {
            disableSnapshot: false,
        },
        msw: {
            handlers: [
                http.post(mockEventRequest.url, () => HttpResponse.json(mockEventRequest.response)),
                http.get(mockUserRequest.url, () => HttpResponse.json(mockUserRequest.response)),
                http.get(`${DEFAULT_HOSTNAME_API}/2.0/files/416044542013`, () =>
                    HttpResponse.json({
                        ...mockFileRequest.response,
                        id: '416044542013',
                        name: 'Book Sample.pdf',
                    }),
                ),
            ],
        },
    },
};

export default meta;
