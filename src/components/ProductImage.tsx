import Image, { ImageProps } from 'next/image';
import React from 'react';

interface ProductImageProps extends Omit<ImageProps, 'fill' | 'alt'> {
  alt: string;
  sizes?: string;
  foregroundClassName?: string;
  backgroundClassName?: string;
}

/**
 * Displays the entire product photograph proportionally while using a softly
 * blurred copy to fill the unchanged image container edge to edge.
 */
const ProductImage: React.FC<ProductImageProps> = ({
  alt,
  sizes = '100vw',
  foregroundClassName = '',
  backgroundClassName = '',
  priority,
  ...imageProps
}) => {
  return (
    <>
      <div className="absolute inset-0 overflow-hidden bg-stone-100" aria-hidden="true">
        <Image
          {...imageProps}
          src={imageProps.src}
          alt=""
          fill
          sizes={sizes}
          unoptimized
          className={`object-cover object-center scale-110 blur-2xl opacity-45 ${backgroundClassName}`}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
        />
      </div>
      <Image
        {...imageProps}
        src={imageProps.src}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized
        className={`object-contain object-center ${foregroundClassName}`}
        priority={priority}
        loading={priority ? undefined : 'lazy'}
      />
    </>
  );
};

export default ProductImage;
