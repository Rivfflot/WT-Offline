      let country = useOperatorFlagsInBattle ? unit.getOperatorCountry() : getCountryOverride(getUnitCountry(unit))
      u.appendOnce(getCountryFlagSubstitute(country), countries, true)
    }
    return countries
  }
