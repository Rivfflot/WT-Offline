      let country = useOperatorFlagsInBattle ? unit.getOperatorCountry() : getCountryOverride(getUnitCountry(unit))
      u.appendOnce(getCountryFlagSubstitute(country), countries, true)
    }
    if (countries.len() == 0) {
      let roomKey = team == Team.B ? "country_axis" : "country_allies"
      foreach (country in getSessionLobbyPublicParam(roomKey, []))
        u.appendOnce(getCountryFlagSubstitute(getCountryOverride(country)), countries, true)
    }
    return countries
  }
