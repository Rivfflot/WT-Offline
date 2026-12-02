<<#cards>>
wtoMapCard {
  id:t='card_<<idx>>'
  wtoMapKey:t='<<mapId>>'
  wtoSelected:t='<<#isSelected>>yes<</isSelected>><<^isSelected>>no<</isSelected>>'
  on_click:t='onToggleMapCard'
  on_hover:t='onHoverMapCard'

  wtoMapThumb {
    background-image:t='<<image>>'

    wtoMapCheckBox {
      wtoMapCheckIcon {}
    }

    <<#variantBadge>>
    textareaNoTab {
      padding:t='4@sf/@pf, 0'
      valign:t='bottom'
      style:t='color:@white'
      background-color:t='@blurBgrColor'
      input-transparent:t='yes'
      text:t='<<variantBadge>>'
    }
    <</variantBadge>>
  }

  textareaNoTab {
    id:t='card_title'
    word-wrap:t='no'
    pare-text:t='yes'
    text:t=''
  }
}
<</cards>>
