// What the home page and /blog share (the header and the post cards), pinned before
// both were split: these passed against the two pages when each had its own copy.
import Blog from '@/pages/Blog.vue';
import Welcome from '@/pages/Welcome.vue';
import type { BlogPost } from '@/types';
import { router, usePage } from '@inertiajs/vue3';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';

vi.mock('@inertiajs/vue3', () => ({
    Head: { name: 'Head', template: '<div />' },
    // `data-inertia` tells a client-side link from a plain one.
    Link: {
        name: 'Link',
        template: '<a :href="href" data-inertia><slot /></a>',
        props: ['href'],
    },
    router: { get: vi.fn(), post: vi.fn() },
    usePage: vi.fn(),
}));

vi.mock('@/routes', () => ({
    dashboard: () => '/admin/dashboard',
    login: () => '/login',
    register: () => '/register',
}));

vi.mock('@/components/UserDropdown.vue', () => ({
    default: {
        name: 'UserDropdown',
        template: '<div data-testid="user-dropdown" />',
        props: ['userName', 'userRole'],
    },
}));

type Wrapper = VueWrapper<any>;

interface Options {
    posts?: BlogPost[];
    featured?: BlogPost[];
    user?: object | null;
    canRegister?: boolean;
}

const post = (id: number, overrides: Partial<BlogPost> = {}): BlogPost => ({
    id,
    title: `Post ${id}`,
    excerpt: `Excerpt ${id}`,
    slug: `post-${id}`,
    featured_image: null,
    author: { id: 1, name: 'Jane' },
    published_at: '2026-01-15T15:30:00.000000Z',
    reading_time: 4,
    tags: [],
    is_featured: false,
    ...overrides,
});

const mountWelcome = ({
    posts = [post(1)],
    featured = [],
    user = null,
    canRegister,
}: Options = {}) => {
    const props = { auth: { user } };
    vi.mocked(usePage).mockReturnValue({ props } as any);

    return mount(Welcome, {
        props: {
            posts,
            featured_posts: featured,
            ...(canRegister === undefined ? {} : { canRegister }),
        } as any,
        global: { mocks: { $page: { props } } },
        attachTo: document.body,
    });
};

const mountBlog = ({
    posts = [post(1)],
    featured = [],
    user = null,
    canRegister,
}: Options = {}) => {
    const props = {
        auth: { user },
        featured_posts: featured,
        perPageOptions: [10, 25, 50],
        ...(canRegister === undefined ? {} : { canRegister }),
        posts: {
            data: posts,
            current_page: 1,
            last_page: 1,
            per_page: 10,
            total: posts.length,
            from: 1,
            to: posts.length,
            prev_page_url: null,
            next_page_url: null,
            links: [],
        },
    };
    vi.mocked(usePage).mockReturnValue({ props } as any);

    return mount(Blog, {
        global: { mocks: { $page: { props } } },
        attachTo: document.body,
    });
};

const pages = [
    {
        name: 'Welcome',
        mountPage: mountWelcome,
        route: '/',
        navLink: { text: 'All Posts', href: '/blog' },
    },
    {
        name: 'Blog',
        mountPage: mountBlog,
        route: '/blog',
        navLink: { text: 'Home', href: '/' },
    },
];

const admin = { id: 2, name: 'Ada Admin', role: 'admin' };
const member = { id: 3, name: 'Mia Member', role: 'member' };

const header = (w: Wrapper) => w.get('header');
const headerLinks = (w: Wrapper) =>
    header(w)
        .findAll('a')
        .map((a) => [a.text(), a.attributes('href')]);
const card = (w: Wrapper, title: string) =>
    w.findAll('article').find((a) => a.get('h4').text() === title)!;
const sectionTitled = (w: Wrapper, title: string) =>
    w.findAll('h3').find((h) => h.text() === title);

let wrapper: Wrapper | undefined;

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('TZ', 'America/New_York');
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllEnvs();
});

describe.each(pages)('$name: header', ({ mountPage, route, navLink }) => {
    it('links to the other listing page', () => {
        wrapper = mountPage();

        expect(headerLinks(wrapper)[0]).toEqual([navLink.text, navLink.href]);
        expect(header(wrapper).get('h1').text()).toBe('Blog');
    });

    it('offers a guest log in and register', () => {
        wrapper = mountPage();

        expect(headerLinks(wrapper).slice(1)).toEqual([
            ['Log in', '/login'],
            ['Register', '/register'],
        ]);
        expect(header(wrapper).text()).not.toContain('Sign out');
        expect(wrapper.find('[data-testid="user-dropdown"]').exists()).toBe(
            false,
        );
    });

    it('leaves register out when registration is closed', () => {
        wrapper = mountPage({ canRegister: false });

        expect(headerLinks(wrapper).slice(1)).toEqual([['Log in', '/login']]);
    });

    it('gives an admin the dashboard link and a sign-out button', async () => {
        wrapper = mountPage({ user: admin });

        expect(headerLinks(wrapper).slice(1)).toEqual([
            ['Dashboard', '/admin/dashboard'],
        ]);
        expect(wrapper.find('[data-testid="user-dropdown"]').exists()).toBe(
            false,
        );

        const signOut = header(wrapper)
            .findAll('button')
            .find((b) => b.text() === 'Sign out')!;
        await signOut.trigger('click');

        expect(router.post).toHaveBeenCalledExactlyOnceWith('/logout');
    });

    it('gives a member the account menu instead', () => {
        wrapper = mountPage({ user: member });

        expect(headerLinks(wrapper).slice(1)).toEqual([]);
        expect(header(wrapper).text()).not.toContain('Sign out');
        expect(wrapper.getComponent({ name: 'UserDropdown' }).props()).toEqual({
            userName: 'Mia Member',
            userRole: 'member',
        });
    });

    it('opens the search panel, and closes it again', async () => {
        wrapper = mountPage();
        expect(wrapper.find('#sidebar-search').exists()).toBe(false);

        await wrapper.get('[aria-label="Open search"]').trigger('click');
        expect(wrapper.find('#sidebar-search').exists()).toBe(true);

        await wrapper.get('[aria-label="Close search"]').trigger('click');
        expect(wrapper.find('#sidebar-search').exists()).toBe(false);
    });

    it('searches its own listing', async () => {
        wrapper = mountPage();
        await wrapper.get('[aria-label="Open search"]').trigger('click');
        await wrapper.get('#sidebar-search').setValue('vue');
        await wrapper.get('#sidebar-search').trigger('keydown.enter');

        expect(vi.mocked(router.get).mock.calls[0].slice(0, 2)).toEqual([
            route,
            { search: 'vue' },
        ]);
    });
});

describe.each(pages)('$name: post cards', ({ mountPage }) => {
    it('links each card to its post, without a full page load', () => {
        wrapper = mountPage({
            posts: [post(1)],
            featured: [post(2, { is_featured: true })],
        });

        for (const [title, href] of [
            ['Post 1', '/blog/post-1'],
            ['Post 2', '/blog/post-2'],
        ]) {
            const link = card(wrapper, title).get('a');

            expect(link.attributes('href')).toBe(href);
            expect(link.attributes('data-inertia')).toBeDefined();
        }
    });

    it('shows a featured post with its badge, author, time, and date', () => {
        wrapper = mountPage({
            posts: [],
            featured: [post(2, { is_featured: true, tags: ['Vue'] })],
        });
        const featured = card(wrapper, 'Post 2');
        const text = featured.text().replace(/\s+/g, ' ');

        expect(sectionTitled(wrapper, 'Featured Posts')).toBeTruthy();
        expect(text).toContain('Featured');
        expect(text).toContain('Excerpt 2');
        expect(text).toContain('By Jane');
        expect(text).toContain('4 min read');
        expect(text).toContain('January 15, 2026');
        // Featured cards show no tags.
        expect(text).not.toContain('Vue');
    });

    it('colors the Featured badge for light and dark mode', () => {
        wrapper = mountPage({ posts: [], featured: [post(2)] });
        const badge = card(wrapper, 'Post 2')
            .findAll('span')
            .find((span) => span.text() === 'Featured')!;

        expect(badge.classes()).toContain('bg-blue-100');
        expect(badge.classes()).toContain('dark:bg-blue-900');
        expect(badge.classes()).toContain('dark:text-blue-200');
    });

    it('shows a recent post with its author, time, date, and no badge', () => {
        wrapper = mountPage({ posts: [post(1)] });
        const recent = card(wrapper, 'Post 1');
        const text = recent.text().replace(/\s+/g, ' ');

        expect(sectionTitled(wrapper, 'Recent Posts')).toBeTruthy();
        expect(text).toContain('Excerpt 1');
        expect(text).toContain('Jane');
        expect(text).not.toContain('By Jane');
        expect(text).toContain('4 min');
        expect(text).not.toContain('min read');
        expect(text).toContain('January 15, 2026');
        expect(text).not.toContain('Featured');
    });

    it('shows at most three tags on a recent post', () => {
        wrapper = mountPage({
            posts: [
                post(1, { tags: ['One', 'Two', 'Three', 'Four'] }),
                post(2),
            ],
        });
        const tags = (title: string) =>
            card(wrapper!, title)
                .findAll('span.rounded')
                .map((s) => s.text());

        expect(tags('Post 1')).toEqual(['One', 'Two', 'Three']);
        expect(tags('Post 2')).toEqual([]);
        expect(card(wrapper, 'Post 2').find('.flex-wrap').exists()).toBe(false);
    });

    it('shows the image when a post has one, and a placeholder when not', () => {
        wrapper = mountPage({
            posts: [
                post(1, { featured_image: 'https://example.com/a.jpg' }),
                post(2),
            ],
            featured: [
                post(3, { featured_image: 'https://example.com/c.jpg' }),
                post(4),
            ],
        });

        for (const title of ['Post 1', 'Post 3']) {
            const img = card(wrapper, title).get('img');

            expect(img.attributes('src')).toMatch(/example\.com/);
            expect(img.attributes('alt')).toBe(title);
            expect(img.attributes('loading')).toBe('lazy');
            expect(card(wrapper, title).find('svg').exists()).toBe(false);
        }

        expect(card(wrapper, 'Post 2').find('img').exists()).toBe(false);
        expect(card(wrapper, 'Post 2').get('svg').classes()).toContain('h-8');
        expect(card(wrapper, 'Post 4').find('img').exists()).toBe(false);
        expect(card(wrapper, 'Post 4').get('svg').classes()).toContain('h-12');
    });

    it('shows the placeholder in place of an image that fails to load', async () => {
        wrapper = mountPage({
            posts: [post(1, { featured_image: 'https://example.com/a.jpg' })],
            featured: [
                post(3, { featured_image: 'https://example.com/c.jpg' }),
            ],
        });

        for (const [title, size] of [
            ['Post 1', 'h-8'],
            ['Post 3', 'h-12'],
        ]) {
            expect(card(wrapper, title).find('svg').exists()).toBe(false);

            await card(wrapper, title).get('img').trigger('error');

            expect(card(wrapper, title).find('img').exists()).toBe(false);
            expect(card(wrapper, title).get('svg').classes()).toContain(size);
        }
    });

    it('has no featured section without featured posts', () => {
        wrapper = mountPage({ posts: [post(1)] });

        expect(sectionTitled(wrapper, 'Featured Posts')).toBeUndefined();
    });

    it('lists featured posts and recent posts in the order sent', () => {
        wrapper = mountPage({
            posts: [post(1), post(2), post(3)],
            featured: [post(8), post(9)],
        });

        expect(wrapper.findAll('article h4').map((h) => h.text())).toEqual([
            'Post 8',
            'Post 9',
            'Post 1',
            'Post 2',
            'Post 3',
        ]);
    });
});

describe('post cards after the page gets new data', () => {
    const changed = post(1, {
        excerpt: 'A new excerpt',
        tags: ['New tag'],
        reading_time: 9,
        published_at: '2026-02-20T15:30:00.000000Z',
    });
    const expectChanged = (w: Wrapper) => {
        const text = card(w, 'Post 1').text().replace(/\s+/g, ' ');

        expect(text).toContain('A new excerpt');
        expect(text).toContain('New tag');
        expect(text).toContain('9 min');
        expect(text).toContain('February 20, 2026');
    };

    it('shows the new excerpt, tags, time, and date on the home page', async () => {
        wrapper = mountWelcome({ posts: [post(1)] });

        await wrapper.setProps({ posts: [changed] });

        expectChanged(wrapper);
    });

    it('shows them on /blog', async () => {
        wrapper = mountBlog({ posts: [post(1)] });
        // The page reads its posts from Inertia's page props, as a partial reload updates them.
        const props = reactive(vi.mocked(usePage).mock.results[0].value.props);
        vi.mocked(usePage).mockReturnValue({ props } as any);
        wrapper.unmount();
        wrapper = mount(Blog, {
            global: { mocks: { $page: { props } } },
            attachTo: document.body,
        });

        props.posts = { ...props.posts, data: [changed] };
        await nextTick();

        expectChanged(wrapper);
    });

    it('tries a new image after the old one failed', async () => {
        wrapper = mountWelcome({
            posts: [post(1, { featured_image: 'https://example.com/a.jpg' })],
        });
        await card(wrapper, 'Post 1').get('img').trigger('error');

        await wrapper.setProps({
            posts: [post(1, { featured_image: 'https://example.com/b.jpg' })],
        });

        expect(card(wrapper, 'Post 1').get('img').attributes('src')).toBe(
            'https://example.com/b.jpg',
        );
    });
});

describe('Welcome: sections', () => {
    it('has no recent section without recent posts', () => {
        wrapper = mountWelcome({ posts: [], featured: [post(2)] });

        expect(sectionTitled(wrapper, 'Recent Posts')).toBeUndefined();
        expect(wrapper.text()).not.toContain('No blog posts yet');
    });

    it('says so when there are no posts at all', () => {
        wrapper = mountWelcome({ posts: [], featured: [] });

        expect(wrapper.text()).toContain('No blog posts yet');
        expect(wrapper.text()).toContain('Check back soon for new content!');
        expect(wrapper.findAll('article')).toHaveLength(0);
    });

    it('does not say so when either list has a post', () => {
        wrapper = mountWelcome({ posts: [post(1)] });

        expect(wrapper.text()).not.toContain('No blog posts yet');
    });

    it('always invites the reader to the full list', () => {
        wrapper = mountWelcome({ posts: [], featured: [] });
        const link = wrapper
            .findAll('a')
            .find((a) => a.text() === 'View All Posts')!;

        expect(link.attributes('href')).toBe('/blog');
        expect(wrapper.get('footer').text()).toContain('Blog. Built with');
    });

    it("dates the footer with the reader's current year", () => {
        vi.useFakeTimers({ now: new Date('2031-06-01T12:00:00Z') });

        try {
            wrapper = mountWelcome({ posts: [], featured: [] });

            expect(wrapper.get('footer').text()).toContain('© 2031 Blog.');
        } finally {
            vi.useRealTimers();
        }
    });

    it('defaults to open registration and no posts', () => {
        vi.mocked(usePage).mockReturnValue({
            props: { auth: { user: null } },
        } as any);
        wrapper = mount(Welcome, {
            global: {
                mocks: { $page: { props: { auth: { user: null } } } },
            },
        });

        expect(headerLinks(wrapper).slice(1)).toContainEqual([
            'Register',
            '/register',
        ]);
        expect(wrapper.text()).toContain('No blog posts yet');
    });
});
