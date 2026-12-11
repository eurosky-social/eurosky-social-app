import {RichText} from '@bsky/sdk/richtext'
import {describe, expect, it} from '@jest/globals'

import {
  chosenTopic,
  firstHashtag,
  followFirstHashtag,
  NEW_TOPIC_DRAFT,
  withKnownSpelling,
  withStartingTopic,
} from '../draft'

function typed(text: string) {
  const rt = new RichText({text})
  rt.detectFacetsWithoutResolution()
  return rt
}

describe('the first hashtag', () => {
  it('is the first #tag of the text, without "#"', () => {
    expect(firstHashtag(typed('Morning light #PhotoOfTheDay #Berlin'))).toBe(
      'PhotoOfTheDay',
    )
  })

  it('is not a cashtag', () => {
    expect(firstHashtag(typed('Buying $EUR today #Markets'))).toBe('Markets')
  })

  it('is missing from text without hashtags', () => {
    expect(firstHashtag(typed('Morning light'))).toBeUndefined()
  })
})

describe('the topic while the text changes', () => {
  it('takes the first hashtag while the writer has not chosen a topic', () => {
    const draft = followFirstHashtag(
      NEW_TOPIC_DRAFT,
      typed('Morning light #PhotoOfTheDay #Berlin'),
    )
    expect(draft).toEqual({value: 'PhotoOfTheDay', followsHashtag: true})
  })

  it('follows the hashtag as it is typed, and clears when it is gone', () => {
    let draft = followFirstHashtag(NEW_TOPIC_DRAFT, typed('Hey #pho'))
    expect(draft.value).toBe('pho')
    draft = followFirstHashtag(draft, typed('Hey #photo'))
    expect(draft.value).toBe('photo')
    draft = followFirstHashtag(draft, typed('Hey'))
    expect(draft).toEqual({value: '', followsHashtag: true})
  })

  it('keeps a topic the writer typed, whatever the hashtags', () => {
    const draft = chosenTopic('Formula 1')
    expect(followFirstHashtag(draft, typed('Lap 12 #F1 #Monza'))).toBe(draft)
  })

  it('stays empty once the writer cleared it by hand', () => {
    const draft = chosenTopic('')
    expect(followFirstHashtag(draft, typed('Hey #photo'))).toBe(draft)
  })

  it('keeps the known spelling while the hashtag names the same topic', () => {
    const known = withKnownSpelling(
      followFirstHashtag(NEW_TOPIC_DRAFT, typed('#PhotoOfTheDay')),
      'Photo of the Day',
    )
    expect(known).toEqual({value: 'Photo of the Day', followsHashtag: true})
    expect(followFirstHashtag(known, typed('#PhotoOfTheDay at dawn'))).toBe(
      known,
    )
    expect(followFirstHashtag(known, typed('#photooftheday'))).toBe(known)
    expect(followFirstHashtag(known, typed('#Berlin'))).toEqual({
      value: 'Berlin',
      followsHashtag: true,
    })
  })
})

describe('the spelling the topics service knows', () => {
  it('replaces a hashtag spelling of the same topic', () => {
    const draft = followFirstHashtag(NEW_TOPIC_DRAFT, typed('#WomensHealth'))
    expect(withKnownSpelling(draft, "Women's Health")).toEqual({
      value: "Women's Health",
      followsHashtag: true,
    })
  })

  it('leaves another topic alone (an answer for an older hashtag)', () => {
    const draft = followFirstHashtag(NEW_TOPIC_DRAFT, typed('#photography'))
    expect(withKnownSpelling(draft, 'Photo')).toBe(draft)
  })

  it('leaves a topic the writer typed as typed', () => {
    const draft = chosenTopic('photo of the day')
    expect(withKnownSpelling(draft, 'Photo of the Day')).toBe(draft)
  })
})

describe('the topic the thread starts with', () => {
  it("fills an untouched topic, as the writer's choice", () => {
    expect(withStartingTopic(NEW_TOPIC_DRAFT, 'Formula 1')).toEqual({
      value: 'Formula 1',
      followsHashtag: false,
    })
  })

  it('replaces a topic the first hashtag filled', () => {
    const draft = followFirstHashtag(NEW_TOPIC_DRAFT, typed('Lap 12 #Monza'))
    expect(withStartingTopic(draft, 'Formula 1')).toEqual(
      chosenTopic('Formula 1'),
    )
  })

  it('leaves a topic the writer typed, picked or cleared', () => {
    for (const draft of [chosenTopic('Night Trains'), chosenTopic('')]) {
      expect(withStartingTopic(draft, 'Formula 1')).toBe(draft)
    }
  })

  it('is cleaned and kept to what a tag holds', () => {
    expect(withStartingTopic(NEW_TOPIC_DRAFT, '  #Formula   1 ').value).toBe(
      'Formula 1',
    )
    const long = 'Night Trains '.repeat(5)
    expect(withStartingTopic(NEW_TOPIC_DRAFT, long).value).toBe(
      'Night Trains Night Trains Night Trains N',
    )
    expect(withStartingTopic(NEW_TOPIC_DRAFT, ' ## ')).toBe(NEW_TOPIC_DRAFT)
  })
})
