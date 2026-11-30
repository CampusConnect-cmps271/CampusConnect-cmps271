import Image from "next/image";

export type PostImageLinks = { url: string; thumbUrl: string };

/**
 * A post's images on its page, styled after the post page design
 * (ameera/post-page-redesign): 16px corners, the soft maroon backdrop. One
 * image shows whole. Several show as a grid of thumbnails (about 50 KB each,
 * loaded as they scroll into view), each
 * opening the full image in a new tab, so a post with 10 photos stays light.
 * The links are signed Storage links that expire, so they are served as-is,
 * not through the image optimizer.
 */
export function PostImages({ images }: { images: PostImageLinks[] }) {
  if (images.length === 0) return null;

  if (images.length === 1) {
    return (
      <div className="relative mt-6 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[var(--maroon-50)]">
        <Image
          src={images[0].url}
          alt="Image shared with this post"
          fill
          unoptimized
          loading="eager"
          sizes="(min-width: 42rem) 42rem, 100vw"
          className="object-contain"
        />
      </div>
    );
  }

  return (
    <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {images.map((image, index) => (
        <li key={image.url}>
          <a
            href={image.url}
            target="_blank"
            rel="noopener noreferrer"
            className="relative block aspect-square overflow-hidden rounded-2xl bg-[var(--maroon-50)] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A]"
          >
            <Image
              src={image.thumbUrl}
              alt={`Image ${index + 1} of ${images.length}`}
              fill
              unoptimized
              loading={index < 3 ? "eager" : "lazy"}
              sizes="(min-width: 42rem) 14rem, 50vw"
              className="object-cover"
            />
            <span className="sr-only"> (opens full size in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
