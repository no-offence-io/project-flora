import {defineField, defineType} from 'sanity'

/** One row of shipping priced by weight: a parcel up to this many grams costs this much. */
export const weightBand = defineType({
  name: 'weightBand',
  title: 'Weight row',
  type: 'object',
  fields: [
    defineField({name: 'upToGrams', title: 'Up to (grams)', type: 'number', validation: (rule) => rule.required().integer().min(1).max(100000)}),
    defineField({name: 'shippingOre', title: 'Price (øre)', type: 'number', validation: (rule) => rule.required().integer().min(0)}),
  ],
  preview: {
    select: {upToGrams: 'upToGrams', shippingOre: 'shippingOre'},
    prepare: ({upToGrams, shippingOre}) => ({title: `Up to ${upToGrams ?? '?'} g`, subtitle: `${(shippingOre ?? 0) / 100} kr`}),
  },
})
