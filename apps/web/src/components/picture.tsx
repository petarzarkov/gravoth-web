/**
 * A picture the build has in several widths (`<src>-<width>.webp`, scripts/site-pictures.py): the browser takes the one
 * its screen needs, and the width and height keep its place on the page before it arrives. Only the `first` picture of
 * a page loads at once; the others wait until they are near the screen.
 */
export const Picture = ({
  src,
  widths,
  ratio,
  sizes,
  alt,
  className,
  first = false,
}: {
  src: string;
  widths: readonly number[];
  /** Width over height. */
  ratio: number;
  sizes: string;
  alt: string;
  className?: string;
  first?: boolean;
}) => {
  const widest = Math.max(...widths);
  return (
    <img
      className={className === undefined ? 'picture' : `picture ${className}`}
      src={`${src}-${Math.min(...widths)}.webp`}
      srcSet={widths
        .map((width) => `${src}-${width}.webp ${width}w`)
        .join(', ')}
      sizes={sizes}
      width={widest}
      height={Math.round(widest / ratio)}
      alt={alt}
      decoding="async"
      {...(first
        ? { fetchPriority: 'high' as const }
        : { loading: 'lazy' as const })}
    />
  );
};
