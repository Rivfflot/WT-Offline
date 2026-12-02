root {
  blur {}
  blur_foreground {}

  frame {
    width:t='0.92@rw'
    max-width:t='1@rw'
    height:t='1@maxWindowHeight'
    class:t='wnd'
    css-hier-invalidate:t='yes'
    isCenteredUnderLogo:t='yes'

    frame_header {
      activeText {
        id:t='wnd_title'
        caption:t='yes'
        text:t='<<wndTitle>>'
      }

      textareaNoTab {
        id:t='selected_counter'
        position:t='relative'
        pos:t='0, 0.5ph-0.5h'
        margin-left:t='2@blockInterval'
        text:t=''
      }

      Button_close { id:t='btn_back' }
    }

    tdiv {
      size:t='pw, fh'
      flow:t='vertical'
      css-hier-invalidate:t='yes'

      tdiv {
        width:t='pw'
        padding:t='1@blockInterval, 1@blockInterval'
        flow:t='vertical'

        tdiv {
          width:t='pw'
          flow:t='horizontal'

          HorizontalListBox {
            id:t='filter_mode_tabs'
            position:t='relative'
            on_select:t='onFilterModeChange'

            shopFilter {
              id:t='mode_all'
              selected:t='yes'
              shopFilterText { text:t='#wto/mapSelector/modeAll' }
            }
            shopFilter {
              id:t='mode_include'
              shopFilterText { text:t='#wto/mapSelector/modeInclude' }
            }
            shopFilter {
              id:t='mode_exclude'
              shopFilterText { text:t='#wto/mapSelector/modeExclude' }
            }
          }
        }

        textareaNoTab {
          id:t='filter_mode_hint'
          width:t='pw'
          smallFont:t='yes'
          overlayTextColor:t='silver'
          margin-top:t='0.5@blockInterval'
          text:t='#wto/mapSelector/hintAll'
        }
      }

      tdiv {
        width:t='pw'
        padding:t='1@blockInterval, 0'
        padding-bottom:t='1@blockInterval'
        flow:t='horizontal'

        tdiv {
          id:t='search_container'
          width:t='fw'
          margin-right:t='1@blockInterval'

          EditBox {
            id:t='filter_edit_box'
            pos:t='0, 0.5ph-0.5h'
            position:t='relative'
            width:t='fw'
            on_activate:t='onFilterEditBoxActivate'
            on_change_value:t='onFilterEditBoxChangeValue'
            on_cancel_edit:t='onFilterEditBoxCancel'
            text:t=''
            edit-hint:t='#wto/mapSelector/searchHint'
          }

          Button_text {
            id:t='filter_edit_cancel_btn'
            pos:t='0, 0.5ph-0.5h'
            position:t='relative'
            class:t='image'
            showConsoleImage:t='no'
            noMargin:t='yes'
            tooltip:t='#mainmenu/btnReset'
            on_click:t='onFilterEditBoxCancel'
            display:t='hide'

            img {
              background-image:t='#ui/gameuiskin#btn_close.svg'
            }
          }
        }

        Button_text {
          id:t='btn_select_all'
          text:t='#wto/mapSelector/selectAllVisible'
          on_click:t='onSelectAllVisible'
          margin-right:t='1@blockInterval'
          ButtonImg {}
        }

        Button_text {
          id:t='btn_clear_selection'
          text:t='#wto/mapSelector/clearSelection'
          on_click:t='onClearSelection'
          ButtonImg {}
        }
      }

      rowSeparator {}

      tdiv {
        size:t='pw, fh'
        flow:t='horizontal'
        css-hier-invalidate:t='yes'

        tdiv {
          size:t='fw, ph'
          position:t='relative'

          tdiv {
            id:t='maps_list'
            size:t='pw, ph'
            flow:t='h-flow'
            overflow-y:t='auto'
            scrollbarShortcuts:t='yes'
            position:t='relative'
            css-hier-invalidate:t='yes'
            wtoFilterMode:t='all'
          }

          textAreaCentered {
            id:t='empty_list_label'
            width:t='0.8pw'
            pos:t='0.5pw-0.5w, 0.5ph-0.5h'
            position:t='absolute'
            text:t='#wto/mapSelector/loading'
          }
        }

        blockSeparator {}

        tdiv {
          id:t='map_preview'
          width:t='1@mapPreferencePreviewSize + 2@framePadding'
          height:t='ph'
          padding:t='1@framePadding'
          flow:t='vertical'
          position:t='relative'
          css-hier-invalidate:t='yes'

          tdiv {
            size:t='pw, 1@mapPreferencePreviewSize'
            position:t='relative'

            img {
              id:t='img_preview'
              size:t='pw, 1@mapPreferencePreviewSize'
              max-width:t='h'
              max-height:t='w'
              pos:t='0.5pw-0.5w, 0'
              position:t='absolute'
              background-image:t=''
              display:t='hide'
            }

            tdiv {
              id:t='tactical-map'
              size:t='pw, 1@mapPreferencePreviewSize'
              max-width:t='h'
              max-height:t='w'
              pos:t='0.5pw-0.5w, 0'
              position:t='absolute'
              display:t='hide'

              tacticalMap {
                size:t='pw, ph'
              }
            }
          }

          textAreaCentered {
            id:t='preview_title'
            width:t='pw'
            margin-top:t='1@blockInterval'
            class:t='active'
            text:t=''
          }

          textAreaCentered {
            id:t='preview_variants'
            width:t='pw'
            smallFont:t='yes'
            margin-top:t='0.5@blockInterval'
            text:t=''
          }

          textAreaCentered {
            id:t='preview_status'
            width:t='pw'
            smallFont:t='yes'
            overlayTextColor:t='silver'
            margin-top:t='0.5@blockInterval'
            text:t='#wto/mapSelector/previewHint'
          }
        }
      }
    }

    navBar {
      navLeft {
        textareaNoTab {
          id:t='footer_summary'
          pos:t='0, 0.5ph-0.5h'
          position:t='relative'
          smallFont:t='yes'
          text:t=''
        }
      }

      navRight {
        Button_text {
          id:t='btn_cancel'
          text:t='#wto/mapSelector/btnCancel'
          _on_click:t='goBack'
          btnName:t='B'
          ButtonImg {}
        }

        Button_text {
          id:t='btn_save'
          text:t='#wto/mapSelector/btnSave'
          on_click:t='onSave'
          visualStyle:t='secondary'
          btnName:t='A'
          ButtonImg {}
        }
      }
    }
  }

  gamercard_div {}
}
