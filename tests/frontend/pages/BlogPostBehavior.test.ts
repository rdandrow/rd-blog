// What the post page's likes, follows, and comments do, pinned before the page was
// split: these passed against the single 667-line page.
import BlogPost from '@/pages/BlogPost.vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

const inertia = vi.hoisted(() => ({
    forms: [] as any[],
    user: null as any,
    routerPost: vi.fn(),
    routerDelete: vi.fn(),
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    return {
        Head: { name: 'Head', template: '<div />', props: ['title'] },
        Link: {
            name: 'Link',
            template: '<a :href="href"><slot /></a>',
            props: ['href'],
        },
        router: { post: inertia.routerPost, delete: inertia.routerDelete },
        // Reactive, as the real form is: the page reads it while it changes.
        useForm: (data: Record<string, unknown>) => {
            const form: any = reactive({
                ...data,
                processing: false,
                errors: {},
                clearErrors: vi.fn((...fields: string[]) => {
                    if (fields.length === 0) form.errors = {};
                    for (const field of fields) delete form.errors[field];
                }),
                post: vi.fn(),
                reset: vi.fn(() => Object.assign(form, data)),
            });
            inertia.forms.push(form);

            return form;
        },
        usePage: () => ({ props: { auth: { user: inertia.user } } }),
    };
});

vi.mock('@/components/MarkdownRender.vue', () => ({
    default: {
        name: 'MarkdownRender',
        template: '<div class="markdown-render">{{ content }}</div>',
        props: ['content'],
    },
}));

vi.mock('@/routes', () => ({
    login: () => '/login',
    register: () => '/register',
}));

vi.mock('@/routes/blog', () => ({
    verifyEmail: (slug: string) => `/blog/${slug}/verify-email`,
}));

type Wrapper = VueWrapper<any>;

const member = {
    id: 7,
    name: 'Mia Member',
    role: 'member',
    email_verified_at: '2024-01-01T00:00:00Z',
};

// The server says which comments this visitor may delete: here, user 7's own.
const comment = (id: number, userId: number, extra: object = {}) => ({
    id,
    content: `Comment ${id}`,
    created_at: '2024-01-15T15:30:00Z',
    user: { id: userId, name: `User ${userId}` },
    can: { delete: userId === 7 },
    ...extra,
});

const post = (extra: object = {}) => ({
    id: 1,
    title: 'A Post',
    slug: 'a-post',
    excerpt: 'Excerpt',
    content: 'Body',
    featured_image: null,
    tags: null,
    is_featured: false,
    is_published: true,
    published_at: '2024-01-15T15:30:00Z',
    reading_time: 4,
    author: { id: 3, name: 'Ann Author' },
    comments: [
        comment(10, 7, { replies: [comment(11, 8), comment(12, 7)] }),
        comment(20, 8),
    ],
    likes_count: 2,
    user_has_liked: false,
    is_following_author: false,
    ...extra,
});

let wrapper: Wrapper | undefined;

const mountPage = (user: any, postExtra: object = {}) => {
    inertia.user = user;
    wrapper = mount(BlogPost, {
        props: { post: post(postExtra), can: { update: false } } as any,
        global: { mocks: { $page: { props: { auth: { user } } } } },
        attachTo: document.body,
    });

    return wrapper;
};

/** The page makes the main comment form first, then the reply form. */
const mainForm = () => inertia.forms[0];
const replyForm = () => inertia.forms[1];

const button = (w: Wrapper, name: string) =>
    w.findAll('button').filter((b) => b.text() === name);

/** The card of the top-level comment with this text. */
const thread = (w: Wrapper, content: string) => {
    const p = w
        .findAll('p.whitespace-pre-wrap')
        .find((el) => el.text() === content)!;

    // A top-level comment's card is the nearest .p-4; a reply's is .p-3.
    return p.element.closest('.rounded-lg')! as HTMLElement;
};

const within = (el: Element, selector: string, text: string) =>
    [...el.querySelectorAll(selector)].filter(
        (node) => node.textContent!.trim() === text,
    ) as HTMLElement[];

beforeEach(() => {
    vi.stubEnv('TZ', 'America/New_York');
    inertia.forms.length = 0;
    inertia.routerPost.mockReset();
    inertia.routerDelete.mockReset();
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('BlogPost: likes and follows', () => {
    it('posts a like for this post, keeping the scroll position', async () => {
        const w = mountPage(member);

        await w.find('button.rounded-lg').trigger('click');

        expect(inertia.routerPost).toHaveBeenCalledExactlyOnceWith(
            '/blog/a-post/like',
            {},
            { preserveScroll: true, onFinish: expect.any(Function) },
        );
    });

    it('sends one like for a double click, and takes the next click once it is answered', async () => {
        const w = mountPage(member);
        const like = w.find('button.rounded-lg');

        await like.trigger('click');
        await like.trigger('click');

        expect(inertia.routerPost).toHaveBeenCalledTimes(1);
        // Not the disabled attribute: a keyboard user's focus would leave the button.
        expect(like.attributes('aria-disabled')).toBe('true');
        expect(like.attributes('disabled')).toBeUndefined();

        inertia.routerPost.mock.calls[0][2].onFinish();
        await nextTick();
        expect(like.attributes('aria-disabled')).toBeUndefined();

        await like.trigger('click');
        expect(inertia.routerPost).toHaveBeenCalledTimes(2);
    });

    it('ignores Enter held down, which would like and unlike in turn', () => {
        const like = mountPage(member).find('button.rounded-lg').element;
        const press = (repeat: boolean) => {
            const event = new KeyboardEvent('keydown', {
                key: 'Enter',
                repeat,
                cancelable: true,
                bubbles: true,
            });
            like.dispatchEvent(event);

            return event.defaultPrevented;
        };

        // The first press goes on to click the button; the browser's repeats don't.
        expect(press(false)).toBe(false);
        expect(press(true)).toBe(true);
    });

    it('fills the heart once liked, and outlines it before', () => {
        expect(
            mountPage(member).find('button.rounded-lg svg').attributes('fill'),
        ).toBe('none');
        wrapper!.unmount();

        const liked = mountPage(member, { user_has_liked: true });
        expect(liked.find('button.rounded-lg svg').attributes('fill')).toBe(
            'currentColor',
        );
        expect(liked.find('button.rounded-lg').classes()).toContain(
            'text-red-600',
        );
    });

    it.each([
        [0, '0 Likes'],
        [1, '1 Like'],
        [2, '2 Likes'],
    ])('labels %i as "%s" on the button', (likes_count, label) => {
        const w = mountPage(member, { likes_count });

        expect(w.find('button.rounded-lg').text().replace(/\s+/g, ' ')).toBe(
            label,
        );
    });

    it('shows guests the count without a button, and nothing at zero', () => {
        const w = mountPage(null, { likes_count: 1 });

        expect(w.find('button.rounded-lg').exists()).toBe(false);
        expect(w.find('article').text().replace(/\s+/g, ' ')).toContain(
            '1 Like',
        );
        expect(w.find('article').text()).not.toContain('Likes');
        w.unmount();

        const none = mountPage(null, { likes_count: 0 });
        expect(none.find('article').text()).not.toMatch(/\bLikes?\b/);
    });

    it('posts a follow for the author, keeping the scroll position', async () => {
        const w = mountPage(member);

        await button(w, 'Follow')[0].trigger('click');

        expect(inertia.routerPost).toHaveBeenCalledExactlyOnceWith(
            '/user/3/follow',
            {},
            { preserveScroll: true },
        );
    });

    it('says Following, in grey, when the reader already follows', () => {
        const w = mountPage(member, { is_following_author: true });

        expect(button(w, 'Follow')).toHaveLength(0);
        expect(button(w, 'Following')[0].classes()).toContain('bg-gray-200');
    });

    it('offers no follow button to guests', () => {
        const w = mountPage(null);

        expect(button(w, 'Follow')).toHaveLength(0);
        expect(button(w, 'Following')).toHaveLength(0);
    });
});

describe('BlogPost: writing a comment', () => {
    it('counts characters and enables the button once there is text', async () => {
        const w = mountPage(member);
        const submit = button(w, 'Post Comment')[0];

        expect(submit.attributes('disabled')).toBeDefined();
        expect(w.text()).toContain('0/1000 characters');

        await w.find('#comment').setValue('Hello');

        expect(mainForm().content).toBe('Hello');
        expect(w.text()).toContain('5/1000 characters');
        expect(submit.attributes('disabled')).toBeUndefined();
    });

    it('keeps the button off for a comment of only spaces', async () => {
        const w = mountPage(member);

        await w.find('#comment').setValue('   ');

        expect(
            button(w, 'Post Comment')[0].attributes('disabled'),
        ).toBeDefined();
    });

    it('posts to this post as a top-level comment', async () => {
        const w = mountPage(member);
        await w.find('#comment').setValue('Hello');
        // A leftover parent must not turn a new comment into a reply.
        mainForm().parent_id = 99;

        await w
            .find('#comment')
            .element.closest('form')!
            .dispatchEvent(new Event('submit', { cancelable: true }));

        expect(mainForm().parent_id).toBeNull();
        expect(mainForm().post).toHaveBeenCalledExactlyOnceWith(
            '/blog/a-post/comments',
            expect.objectContaining({ preserveScroll: true }),
        );
    });

    it('clears the box once the comment is saved', async () => {
        const w = mountPage(member);
        await w.find('#comment').setValue('Hello');
        await w.find('form').trigger('submit');

        mainForm().post.mock.calls[0][1].onSuccess();
        await flushPromises();

        expect(mainForm().reset).toHaveBeenCalledTimes(1);
        expect((w.find('#comment').element as HTMLTextAreaElement).value).toBe(
            '',
        );
    });

    it('shows that it is posting, and blocks a second click', async () => {
        const w = mountPage(member);
        await w.find('#comment').setValue('Hello');

        mainForm().processing = true;
        await flushPromises();

        const submit = w.find('form button[type="submit"]');
        expect(submit.text()).toBe('Posting...');
        expect(submit.attributes('disabled')).toBeDefined();
    });

    it('limits a comment to 1000 characters in the box itself', () => {
        const w = mountPage(member);

        expect(w.find('#comment').attributes('maxlength')).toBe('1000');
        expect(w.find('#comment').attributes('required')).toBeDefined();
    });

    it('asks an unverified reader to verify, and a guest to log in', () => {
        const unverified = mountPage({ ...member, email_verified_at: null });

        expect(unverified.find('#comment').exists()).toBe(false);
        expect(
            unverified.find('a[href="/blog/a-post/verify-email"]').text(),
        ).toBe('Verify your email');
        expect(unverified.find('a[href="/login"]').exists()).toBe(false);
        expect(button(unverified, 'Reply')).toHaveLength(0);
        unverified.unmount();

        const guest = mountPage(null);
        expect(guest.find('#comment').exists()).toBe(false);
        expect(guest.find('a[href="/login"]').text()).toBe('Log in');
        expect(guest.find('a[href="/register"]').text()).toBe('register');
        expect(guest.find('a[href$="/verify-email"]').exists()).toBe(false);
    });
});

describe('BlogPost: the comment list', () => {
    it('counts comments and their replies in the heading', () => {
        // Two comments, the first with two replies.
        expect(mountPage(member).find('h2').text()).toBe('Comments (4)');
        wrapper!.unmount();

        expect(mountPage(member, { comments: [] }).find('h2').text()).toBe(
            'Comments (0)',
        );
        expect(wrapper!.text()).toContain(
            'No comments yet. Be the first to comment!',
        );
    });

    it('shows each comment with its author, initial, and local time', () => {
        const w = mountPage(member, {
            comments: [
                {
                    ...comment(10, 8),
                    user: { id: 8, name: 'zed' },
                    replies: [
                        { ...comment(11, 9), user: { id: 9, name: 'yan' } },
                    ],
                },
            ],
        });
        const card = thread(w, 'Comment 10');

        expect(within(card, '.h-8.w-8', 'Z')).toHaveLength(1);
        expect(within(card, '.h-6.w-6', 'Y')).toHaveLength(1);
        expect(within(card, 'p', 'zed')).toHaveLength(1);
        // 15:30 UTC is 10:30 AM in New York.
        expect(
            [...card.querySelectorAll('p.text-xs')].map((p) =>
                p.textContent!.trim().replace(/\s+/g, ' '),
            ),
        ).toEqual([
            'January 15, 2024 at 10:30 AM',
            'January 15, 2024 at 10:30 AM',
        ]);
    });

    it('shows a whole emoji when a name starts with one', () => {
        const w = mountPage(member, {
            comments: [
                {
                    ...comment(10, 8),
                    user: { id: 8, name: '😀 Emoji Fan' },
                    replies: [
                        {
                            ...comment(11, 9),
                            user: { id: 9, name: '👨‍👩‍👧 Family' },
                        },
                    ],
                },
            ],
        });
        const card = thread(w, 'Comment 10');

        expect(within(card, '.h-8.w-8', '😀')).toHaveLength(1);
        expect(within(card, '.h-6.w-6', '👨‍👩‍👧')).toHaveLength(1);
    });

    it("shows a whole emoji for the post's author too", () => {
        const w = mountPage(member, {
            author: { id: 3, name: '😀 Emoji Fan' },
        });

        expect(w.get('.h-8.w-8.bg-gray-300').text()).toBe('😀');
    });

    it('shows A, for Anonymous, when the post has no author', () => {
        const w = mountPage(member, { author: null });

        expect(w.get('.h-8.w-8.bg-gray-300').text()).toBe('A');
    });

    it('nests replies under their comment', () => {
        const w = mountPage(member);

        const first = thread(w, 'Comment 10');
        expect(first.textContent).toContain('Comment 11');
        expect(first.textContent).toContain('Comment 12');
        expect(thread(w, 'Comment 20').textContent).not.toContain('Comment 11');
    });

    it('shows the post date in long form', () => {
        const w = mountPage(member);

        expect(w.find('time').text()).toBe('January 15, 2024');
        expect(w.find('time').attributes('datetime')).toBe(
            '2024-01-15T15:30:00Z',
        );
    });
});

describe('BlogPost: a comment the server turns down', () => {
    const alerts = (w: Wrapper) =>
        w.findAll('[role="alert"]').map((el) => el.text());

    it('says why under the comment box', async () => {
        const w = mountPage(member);
        expect(alerts(w)).toEqual([]);

        mainForm().errors.content = 'The content field is required.';
        await nextTick();

        expect(alerts(w)).toEqual(['The content field is required.']);
        expect(w.get('#comment').attributes('aria-invalid')).toBe('true');
    });

    it('says why under the reply box', async () => {
        const w = mountPage(member);
        await within(thread(w, 'Comment 20'), 'button', 'Reply')[0].click();
        await nextTick();

        replyForm().errors.content = 'The content field is too long.';
        await nextTick();

        expect(
            within(
                thread(w, 'Comment 20'),
                '[role="alert"]',
                'The content field is too long.',
            ),
        ).toHaveLength(1);
        expect(alerts(w)).toHaveLength(1);
        expect(
            thread(w, 'Comment 20')
                .querySelector('textarea')!
                .getAttribute('aria-invalid'),
        ).toBe('true');
    });

    it.each(['Cancel', 'Reply'])(
        'forgets why once the reader presses %s',
        async (name) => {
            const w = mountPage(member);
            await within(thread(w, 'Comment 20'), 'button', 'Reply')[0].click();
            await nextTick();
            replyForm().errors.content = 'The content field is too long.';
            await nextTick();
            expect(alerts(w)).toHaveLength(1);

            // Cancel this reply, or start one to the other comment instead.
            const card = name === 'Cancel' ? 'Comment 20' : 'Comment 10';
            within(thread(w, card), 'button', name)[0].click();
            await nextTick();
            if (name === 'Cancel') {
                expect(replyForm().errors).toEqual({});
            }

            expect(alerts(w)).toEqual([]);
        },
    );

    it('says so above the list when the comment replied to is gone, form and all', async () => {
        const w = mountPage(member);
        await within(thread(w, 'Comment 20'), 'button', 'Reply')[0].click();
        await nextTick();

        // The page comes back without comment 20, so its reply form is gone too.
        replyForm().errors.parent_id = 'That comment is no longer there.';
        await w.setProps({ post: post({ comments: [comment(10, 7)] }) });

        expect(alerts(w)).toEqual([
            "Your reply wasn't posted: That comment is no longer there.",
        ]);
    });

    it('stops saying a reply was not posted once the reader sends a comment', async () => {
        const w = mountPage(member);
        replyForm().errors.parent_id = 'That comment is no longer there.';
        replyForm().errors.content = 'The content field is too long.';
        await nextTick();
        expect(alerts(w)).toHaveLength(1);

        await w.get('#comment').setValue('Another comment');
        await w.get('#comment').element.closest('form')!.requestSubmit();
        await nextTick();

        expect(mainForm().post).toHaveBeenCalledTimes(1);
        expect(alerts(w)).toEqual([]);
        // A reply still being written keeps its own error.
        expect(replyForm().errors).toEqual({
            content: 'The content field is too long.',
        });
    });
});

describe('BlogPost: deleting comments', () => {
    const deletable = (w: Wrapper) =>
        ['Comment 10', 'Comment 11', 'Comment 12', 'Comment 20'].filter(
            (content) => {
                const p = w
                    .findAll('p.whitespace-pre-wrap')
                    .find((el) => el.text() === content);
                if (!p) return false;
                const header = p.element.previousElementSibling!;

                return within(header, 'button', 'Delete').length === 1;
            },
        );

    it('offers Delete on the comments and replies the server allows', () => {
        expect(deletable(mountPage(member))).toEqual([
            'Comment 10',
            'Comment 12',
        ]);
    });

    it("follows the server's answer, not the visitor's role or whose comment it is", () => {
        const comments = [
            comment(10, 7, {
                can: { delete: false },
                replies: [comment(11, 8, { can: { delete: true } })],
            }),
            comment(20, 8),
        ];

        expect(
            deletable(mountPage({ ...member, role: 'admin' }, { comments })),
        ).toEqual(['Comment 11']);
    });

    it('deletes after the reader confirms, keeping the scroll position', async () => {
        const confirm = vi.fn(() => true);
        vi.stubGlobal('confirm', confirm);
        const w = mountPage(member);

        await button(w, 'Delete')[0].trigger('click');

        expect(confirm).toHaveBeenCalledWith(
            'Are you sure you want to delete this comment?',
        );
        expect(inertia.routerDelete).toHaveBeenCalledExactlyOnceWith(
            '/comments/10',
            { preserveScroll: true },
        );

        await button(w, 'Delete')[1].trigger('click');
        expect(inertia.routerDelete).toHaveBeenLastCalledWith('/comments/12', {
            preserveScroll: true,
        });
    });

    it('does nothing when the reader cancels', async () => {
        vi.stubGlobal(
            'confirm',
            vi.fn(() => false),
        );
        const w = mountPage(member);

        await button(w, 'Delete')[0].trigger('click');

        expect(inertia.routerDelete).not.toHaveBeenCalled();
    });
});

describe('BlogPost: replying', () => {
    const replyBox = (w: Wrapper) =>
        w.findAll('textarea[placeholder="Write your reply..."]');

    it('opens one reply form under the comment, in place of its Reply button', async () => {
        const w = mountPage(member);
        expect(button(w, 'Reply')).toHaveLength(2);
        expect(replyBox(w)).toHaveLength(0);

        await button(w, 'Reply')[0].trigger('click');

        expect(replyBox(w)).toHaveLength(1);
        expect(
            thread(w, 'Comment 10').querySelector('textarea'),
        ).not.toBeNull();
        expect(within(thread(w, 'Comment 10'), 'button', 'Reply')).toHaveLength(
            0,
        );
        expect(within(thread(w, 'Comment 20'), 'button', 'Reply')).toHaveLength(
            1,
        );
        expect(replyForm().parent_id).toBe(10);
    });

    it('moves the form, emptied, when another comment is replied to', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('Half a thought');

        await within(thread(w, 'Comment 20'), 'button', 'Reply')[0].click();
        await flushPromises();

        expect(replyBox(w)).toHaveLength(1);
        expect(
            thread(w, 'Comment 20').querySelector('textarea'),
        ).not.toBeNull();
        expect(replyForm().parent_id).toBe(20);
        expect(replyForm().content).toBe('');
        expect((replyBox(w)[0].element as HTMLTextAreaElement).value).toBe('');
    });

    it('counts characters and enables Post Reply once there is text', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        const submit = button(w, 'Post Reply')[0];

        expect(submit.attributes('disabled')).toBeDefined();

        await replyBox(w)[0].setValue('Yes');

        expect(replyForm().content).toBe('Yes');
        expect(
            thread(w, 'Comment 10').textContent!.replace(/\s+/g, ' '),
        ).toContain('3/1000 characters');
        expect(submit.attributes('disabled')).toBeUndefined();

        await replyBox(w)[0].setValue('  ');
        expect(submit.attributes('disabled')).toBeDefined();
    });

    it('posts the reply to this post under its parent', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('Yes');

        await replyBox(w)[0]
            .element.closest('form')!
            .dispatchEvent(new Event('submit', { cancelable: true }));

        expect(replyForm().parent_id).toBe(10);
        expect(replyForm().post).toHaveBeenCalledExactlyOnceWith(
            '/blog/a-post/comments',
            expect.objectContaining({ preserveScroll: true }),
        );
        expect(mainForm().post).not.toHaveBeenCalled();
    });

    it('closes and clears the form once the reply is saved', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('Yes');
        await replyBox(w)[0]
            .element.closest('form')!
            .dispatchEvent(new Event('submit', { cancelable: true }));

        replyForm().post.mock.calls[0][1].onSuccess();
        await flushPromises();

        expect(replyForm().reset).toHaveBeenCalledTimes(1);
        expect(replyBox(w)).toHaveLength(0);
        expect(button(w, 'Reply')).toHaveLength(2);
    });

    it('closes and clears the form on Cancel, without posting', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('Never mind');

        await button(w, 'Cancel')[0].trigger('click');

        expect(replyBox(w)).toHaveLength(0);
        expect(replyForm().reset).toHaveBeenCalledTimes(1);
        expect(replyForm().post).not.toHaveBeenCalled();
        expect(button(w, 'Reply')).toHaveLength(2);
    });

    it('shows that the reply is posting, and blocks a second click', async () => {
        const w = mountPage(member);
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('Yes');

        replyForm().processing = true;
        await flushPromises();

        const submit = w.find(
            'textarea[placeholder="Write your reply..."] ~ * button, form.space-y-3 button[type="submit"]',
        );
        expect(submit.text()).toBe('Posting...');
        expect(submit.attributes('disabled')).toBeDefined();
    });

    it('keeps the main comment box separate from the reply box', async () => {
        const w = mountPage(member);
        await w.find('#comment').setValue('Top level');
        await button(w, 'Reply')[0].trigger('click');
        await replyBox(w)[0].setValue('A reply');

        expect(mainForm().content).toBe('Top level');
        expect(replyForm().content).toBe('A reply');
    });
});
