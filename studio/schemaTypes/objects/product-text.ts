import {defineArrayMember, defineType} from 'sanity'

/**
 * A product description with formatting: paragraphs, a small heading, bullet and numbered lists,
 * bold, italic, links and a dividing line. Written in the dashboard's editor, which also keeps the
 * plain `description` in step with it; the shop shows this only while the two say the same thing.
 * Registered with the internationalized-array plugin as `internationalizedArrayProductText`.
 */
export const productText = defineType({
  name: 'productText',
  title: 'Formatted text',
  type: 'array',
  of: [
    defineArrayMember({
      type: 'block',
      styles: [
        {title: 'Normal', value: 'normal'},
        {title: 'Heading', value: 'h3'},
      ],
      lists: [
        {title: 'Bullets', value: 'bullet'},
        {title: 'Numbered', value: 'number'},
      ],
      marks: {
        decorators: [
          {title: 'Bold', value: 'strong'},
          {title: 'Italic', value: 'em'},
        ],
        annotations: [{name: 'link', type: 'object', title: 'Link', fields: [{name: 'href', type: 'string', title: 'Address'}]}],
      },
    }),
    defineArrayMember({
      type: 'object',
      name: 'divider',
      title: 'Dividing line',
      fields: [{name: 'style', type: 'string', hidden: true}],
      preview: {prepare: () => ({title: '— dividing line —'})},
    }),
  ],
})
